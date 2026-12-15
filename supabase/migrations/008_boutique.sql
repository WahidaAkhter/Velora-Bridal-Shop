-- Apply after 007. Client roles may never assign their own permissions.
create or replace function public.handle_new_user() returns trigger language plpgsql
security definer set search_path=public,pg_temp as $$
begin
 insert into profiles(id,full_name,phone) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'),new.raw_user_meta_data->>'phone') on conflict do nothing;
 return new;
end $$;
revoke insert,update,delete on profiles from public,anon,authenticated;
grant update(full_name,phone) on profiles to authenticated;

create table boutique_state (
 user_id uuid references auth.users on delete cascade default auth.uid(),
 section text check(section in ('cart','looks','chat')),
 content jsonb not null check(jsonb_typeof(content)='array' and octet_length(content::text)<2000000),
 primary key(user_id,section)
);
alter table boutique_state enable row level security;
create policy owner on boutique_state for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update,delete on boutique_state to authenticated;

create table product_reviews(
 id uuid primary key default gen_random_uuid(), product_id text not null references products on delete cascade,
 user_id uuid default auth.uid() not null references auth.users on delete cascade,
 author text not null check(length(trim(author)) between 1 and 100), rating integer not null check(rating between 1 and 5),
 title text, comment text not null check(length(trim(comment)) between 1 and 4000),
 approved boolean not null default false, created_at timestamptz default now(), unique(product_id,user_id)
);
alter table product_reviews enable row level security;
create policy published on product_reviews for select using(approved or is_admin());
create policy submit on product_reviews for insert to authenticated with check(user_id=auth.uid() and not approved);
create policy moderation on product_reviews for all to authenticated using(is_admin()) with check(is_admin());
grant select on product_reviews to anon,authenticated;
grant insert,update,delete on product_reviews to authenticated;

create table newsletter(email text primary key check(email ~ '^[^ @]+@[^ @]+[.][^ @]+$' and length(email)<=254), created_at timestamptz default now());
alter table newsletter enable row level security;
create policy subscribers on newsletter for all to authenticated using(is_admin()) with check(is_admin());
grant select,delete on newsletter to authenticated;
create function subscribe(address text) returns void language sql security definer set search_path=public,pg_temp as $$
 insert into newsletter(email) values(lower(trim(address))) on conflict do nothing;
$$;

alter table vouchers add column expires_on date, add check(type<>'percentage' or value<=100);
alter table product_variants add check(price>=0 and stock>=0);
alter table orders add column return_status text check(return_status in ('Requested','Approved','Declined','Received')),
 add column request_key uuid unique, add column shipping_service text, add column studio_notes jsonb;
create function voucher_preview(input_code text) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('code',code,'type',type,'value',value,'minSpend',min_spend,'description',description)
 from vouchers where code=upper(trim(input_code)) and active and (expires_on is null or expires_on>=current_date);
$$;
-- Preserve the original transactional stock/pricing engine behind a narrower entrypoint.
alter function place_order(jsonb,jsonb,text,text,text) rename to create_order_internal;
revoke execute on function create_order_internal(jsonb,jsonb,text,text,text) from public,anon,authenticated;
create function place_order(items jsonb,shipping jsonb,shipping_method text,voucher_code text,expected_total numeric,attempt uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; oid text; previous orders; field text;
begin
 if attempt is null then raise exception 'Missing checkout reference'; end if;
 perform pg_advisory_xact_lock(hashtextextended(attempt::text,0));
 select * into previous from orders where request_key=attempt;
 if found then
   if previous.user_id is distinct from auth.uid() or previous.shipping_address is distinct from shipping then raise exception 'Invalid order reference'; end if;
   oid:=previous.id;
 else
   foreach field in array array['firstName','lastName','street','city','zip','country','phone','email'] loop
     if coalesce(length(trim(shipping->>field)),0) not between 1 and 300 then raise exception 'Check your delivery details'; end if;
   end loop;
   if shipping->>'email' !~ '^[^ @]+@[^ @]+[.][^ @]+$' or shipping_method not in ('std','prio','eco') or shipping_method is null then raise exception 'Check your delivery details'; end if;
   if octet_length(items::text)>100000 or octet_length(shipping::text)>10000 then raise exception 'Order details too large'; end if;
   if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 100
     or exists(select from jsonb_array_elements(items) i where coalesce(i->>'quantity','') !~ '^[1-9][0-9]{0,2}$') then raise exception 'Check the quantities in your bag'; end if;
   if nullif(trim(voucher_code),'') is not null and voucher_preview(voucher_code) is null then raise exception 'Voucher unavailable or expired'; end if;
   result:=create_order_internal(items,shipping,shipping_method,voucher_code,'Cash on Delivery');
   if (result->>'total')::numeric is distinct from expected_total then raise exception 'Prices changed. Refresh your bag before ordering.'; end if;
   oid:=result->>'order_id';
   update orders set request_key=attempt,shipping_service=shipping_method,
    studio_notes=(select jsonb_agg(jsonb_build_object('variant',i->>'variant_id','look',left(i->>'look',500))) from jsonb_array_elements(items) i where i->>'look' is not null)
    where id=oid;
 end if;
 return (select (to_jsonb(o)-'request_key')||jsonb_build_object('order_items',(select jsonb_agg(x) from order_items x where x.order_id=o.id)) from orders o where id=oid);
end $$;

create function manage_order(oid text,action text,tracking text default null,shipper text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r orders; staff boolean:=is_admin();
begin
 select * into r from orders where id=oid for update;
 if not found or auth.uid() is null or (not staff and r.user_id is distinct from auth.uid()) then raise exception 'Order unavailable'; end if;
 if action='cancelled' and (r.status='pending' or (staff and r.status in ('confirmed','in_production'))) then
   update product_variants v set stock=v.stock+x.quantity from order_items x where x.order_id=oid and x.variant_id=v.id;
   update orders set status='cancelled',payment_status='cancelled',updated_at=now() where id=oid;
 elsif action='Requested' and r.status='delivered' and r.return_status is null then
   update orders set return_status=action,updated_at=now() where id=oid;
 elsif staff and ((r.return_status='Requested' and action in ('Approved','Declined')) or (r.return_status='Approved' and action='Received')) then
   update orders set return_status=action,updated_at=now() where id=oid;
 elsif staff and ((r.status='pending' and action='confirmed') or (r.status='confirmed' and action='in_production') or
   (r.status='in_production' and action='shipped' and trim(tracking)<>'' and trim(shipper)<>'') or (r.status='shipped' and action='delivered')) then
   update orders set status=action::order_status,updated_at=now(),payment_status=case when action='delivered' then 'paid' else payment_status end,
    tracking_number=case when action='shipped' then tracking else tracking_number end,carrier=case when action='shipped' then shipper else carrier end where id=oid;
 else raise exception 'Order status has changed. Refresh and retry.'; end if;
end $$;

-- New York salon. Serialize changes per day and account for two-hour appointments.
alter table appointments drop constraint uq_appointments_location_slot;
alter table appointments drop constraint appointments_status_check;
alter table appointments add check(status in ('Pending','Confirmed','Cancelled','Completed'));
alter table appointments alter column status set default 'Pending';
create unique index active_slot on appointments(boutique_location,slot_start) where status<>'Cancelled';
revoke insert,update,delete on appointments from public,anon,authenticated;
create function fitting_slots(day date,experience text,excluded uuid default null) returns setof text
language sql volatile security definer set search_path=public,pg_temp as $$
 select s from unnest(array['10:00','11:30','14:00','16:00']) s
 cross join lateral (select (day+s::time) at time zone 'America/New_York' as t) slot
 where t>now() and not exists(select from appointments a where a.status<>'Cancelled'
 and (a.id is distinct from excluded or not is_admin())
 and a.slot_start<t+case when experience like 'VIP%' then interval '120 minutes' else interval '90 minutes' end
 and t<a.slot_start+case when a.service like 'VIP%' then interval '120 minutes' else interval '90 minutes' end);
$$;
create function book_fitting(day date,slot text,details jsonb,existing uuid default null) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare aid uuid; experience text:=details->>'service'; stamp timestamptz;
begin
 if existing is not null then
   if not is_admin() then raise exception 'Staff only'; end if;
   select service into strict experience from appointments where id=existing and status in ('Pending','Confirmed') for update;
 end if;
 perform pg_advisory_xact_lock(day-date '2000-01-01');
 if not exists(select from fitting_slots(day,experience,existing) s where s=slot) then raise exception 'Please choose another time'; end if;
 stamp:=(day+slot::time) at time zone 'America/New_York';
 if existing is not null then update appointments set slot_start=stamp,updated_at=now() where id=existing; return existing; end if;
 if coalesce(trim(details->>'name'),'')='' or coalesce(details->>'email','') !~ '^[^ @]+@[^ @]+[.][^ @]+$' or coalesce(trim(details->>'phone'),'')='' then raise exception 'Check your contact details'; end if;
 insert into appointments(user_id,full_name,email,phone,slot_start,service,wedding_date,notes)
 values(auth.uid(),details->>'name',details->>'email',details->>'phone',stamp,experience,nullif(details->>'weddingDate','')::date,details->>'notes') returning id into aid;
 return aid;
end $$;
create function close_fitting(aid uuid,outcome text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update appointments set status=outcome,updated_at=now() where id=aid and status in ('Pending','Confirmed')
 and ((user_id=auth.uid() and outcome='Cancelled' and slot_start>now()) or (is_admin() and (outcome='Cancelled' or (status='Pending' and outcome='Confirmed') or (status='Confirmed' and outcome='Completed'))));
 if not found then raise exception 'Reservation unavailable'; end if;
end $$;
grant execute on function subscribe,voucher_preview,place_order,book_fitting,fitting_slots to anon,authenticated;
grant execute on function manage_order,close_fitting to authenticated;


create function save_address(aid uuid,details jsonb,remove_entry boolean default false) returns void
language plpgsql security invoker set search_path=public,pg_temp as $$
declare owner_id uuid:=auth.uid(); make_default boolean:=coalesce((details->>'isDefault')::boolean,false);
begin
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,1));
 if aid is not null and not exists(select from addresses where user_id=owner_id and id=aid) then raise exception 'Address unavailable'; end if;
 if remove_entry then delete from addresses where id=aid and user_id=owner_id;
 else
 if make_default then update addresses set is_default=false where user_id=owner_id; end if;
 insert into addresses(id,user_id,title,first_name,last_name,street,city,state,zip,country,phone,is_default)
 values(coalesce(aid,gen_random_uuid()),owner_id,details->>'title',details->>'firstName',details->>'lastName',details->>'street',details->>'city',details->>'state',details->>'zip',details->>'country',details->>'phone',make_default)
 on conflict(id) do update set title=excluded.title,first_name=excluded.first_name,last_name=excluded.last_name,
 street=excluded.street,city=excluded.city,state=excluded.state,zip=excluded.zip,country=excluded.country,phone=excluded.phone,is_default=make_default,updated_at=now() where addresses.user_id=owner_id;
 end if;
 if not exists(select from addresses where user_id=owner_id and is_default) then update addresses set is_default=true where id=(select id from addresses where user_id=owner_id order by created_at limit 1); end if;
end $$;
grant execute on function save_address to authenticated;

-- A new listing always starts with a purchasable variant.
create function new_listing(details jsonb) returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare pid text:='atelier-'||gen_random_uuid();
begin
 insert into products(id,name,slug,image,price,category,category_name,collection,description,stock)
 values(pid,details->>'name',details->>'slug',details->>'image',(details->>'price')::numeric,details->>'category',details->>'category_name',details->>'collection',details->>'description',(details->>'stock')::int);
 insert into product_variants(id,product_id,name,price,stock) values(pid||'-default',pid,'Standard Atelier Sizing',(details->>'price')::numeric,(details->>'stock')::int);
end $$;
grant execute on function new_listing to authenticated;
create function guard_open_items() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if exists(select from order_items i join orders o on o.id=i.order_id where i.variant_id=old.id and o.status not in ('cancelled','delivered')) then raise exception 'Finish open orders before deleting this option'; end if;
 return old;
end $$;
create trigger guard_open_variant before delete on product_variants for each row execute function guard_open_items();

alter table vouchers add column advertised boolean not null default false;
update vouchers set advertised=true where code in ('VELORA20','WELCOME10','LUXE100','FREESHIP');
create function published_offers() returns setof vouchers language sql stable security definer set search_path=public,pg_temp as $$
 select * from vouchers where advertised and active and (expires_on is null or expires_on>=current_date) order by code;
$$;
grant execute on function published_offers to authenticated,anon;

-- Explicit grants for projects without Supabase's automatic public-schema grants.
grant select on products,product_variants to anon,authenticated;
grant select on profiles,orders,order_items,appointments to authenticated;
grant select,insert,update,delete on addresses,wishlists,vouchers to authenticated;
grant insert,update,delete on products,product_variants to authenticated;
revoke insert,update,delete on orders,order_items from public,anon,authenticated;
