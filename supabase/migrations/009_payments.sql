-- Apply after 008, together with the matching frontend and server.
-- Replaces cash on delivery with Stripe test cards and payment at the boutique.
-- Orders already placed as cash on delivery keep their label and can still be completed.
alter table orders add column payment_session text;

drop function place_order(jsonb,jsonb,text,text,numeric,uuid);
create function place_order(items jsonb,shipping jsonb,shipping_method text,voucher_code text,expected_total numeric,attempt uuid,payment text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; oid text; previous orders; field text;
begin
 if attempt is null then raise exception 'Missing checkout reference'; end if;
 if payment is null or payment not in ('card','boutique') then raise exception 'Choose a payment method'; end if;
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
   result:=create_order_internal(items,shipping,shipping_method,voucher_code,case payment when 'card' then 'Card' else 'Pay at boutique' end);
   if (result->>'total')::numeric is distinct from expected_total then raise exception 'Prices changed. Refresh your bag before ordering.'; end if;
   oid:=result->>'order_id';
   update orders set request_key=attempt,shipping_service=shipping_method,
    payment_status=case payment when 'card' then 'awaiting_payment' else 'pay_at_boutique' end
    where id=oid;
 end if;
 return (select (to_jsonb(o)-'request_key'-'payment_session')||jsonb_build_object('order_items',(select jsonb_agg(x) from order_items x where x.order_id=o.id)) from orders o where id=oid);
end $$;
grant execute on function place_order(jsonb,jsonb,text,text,numeric,uuid,text) to anon,authenticated;

-- Same steps as 008, plus: unpaid cards cannot be confirmed, unpaid boutique orders cannot ship,
-- and cancelling a paid order flags the refund staff must make.
create or replace function manage_order(oid text,action text,tracking text default null,shipper text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r orders; staff boolean:=is_admin();
begin
 select * into r from orders where id=oid for update;
 if not found or auth.uid() is null or (not staff and r.user_id is distinct from auth.uid()) then raise exception 'Order unavailable'; end if;
 if action='cancelled' and (r.status='pending' or (staff and r.status in ('confirmed','in_production'))) then
   update product_variants v set stock=v.stock+x.quantity from order_items x where x.order_id=oid and x.variant_id=v.id;
   update orders set status='cancelled',payment_status=case when r.payment_status='paid' then 'refund_due' else 'cancelled' end,updated_at=now() where id=oid;
 elsif action='Requested' and r.status='delivered' and r.return_status is null then
   update orders set return_status=action,updated_at=now() where id=oid;
 elsif staff and ((r.return_status='Requested' and action in ('Approved','Declined')) or (r.return_status='Approved' and action='Received')) then
   update orders set return_status=action,updated_at=now() where id=oid;
 elsif staff and action='paid' and r.payment_status='pay_at_boutique' then
   update orders set payment_status='paid',updated_at=now() where id=oid;
 elsif staff and action='refunded' and r.payment_status='refund_due' then
   update orders set payment_status='refunded',updated_at=now() where id=oid;
 elsif staff and action='confirmed' and r.payment_status='awaiting_payment' then raise exception 'Card payment has not been completed';
 elsif staff and action='shipped' and r.payment_status='pay_at_boutique' then raise exception 'Record the boutique payment before dispatch';
 elsif staff and ((r.status='pending' and action='confirmed') or (r.status='confirmed' and action='in_production') or
   (r.status='in_production' and action='shipped' and trim(tracking)<>'' and trim(shipper)<>'') or (r.status='shipped' and action='delivered')) then
   update orders set status=action::order_status,updated_at=now(),payment_status=case when action='delivered' then 'paid' else payment_status end,
    tracking_number=case when action='shipped' then tracking else tracking_number end,carrier=case when action='shipped' then shipper else carrier end where id=oid;
 else raise exception 'Order status has changed. Refresh and retry.'; end if;
end $$;

-- Server only. The Express server calls this after checking the session with Stripe.
create function card_payment(oid text,action text default 'read',session text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r orders;
begin
 select * into r from orders where id=oid and payment_method='Card' for update;
 if not found then raise exception 'Order unavailable'; end if;
 if action='open' then
   if r.payment_status<>'awaiting_payment' or session is null then raise exception 'This order is no longer awaiting payment'; end if;
   update orders set payment_session=session,updated_at=now() where id=oid;
 elsif action in ('paid','expired') then
   if r.payment_session is distinct from session then raise exception 'Payment does not match this order'; end if;
   if action='paid' then
     update orders set payment_status=case payment_status when 'awaiting_payment' then 'paid' else 'refund_due' end,updated_at=now()
      where id=oid and payment_status in ('awaiting_payment','cancelled');
   else
     if r.payment_status='awaiting_payment' then
       update product_variants v set stock=v.stock+x.quantity from order_items x where x.order_id=oid and x.variant_id=v.id;
       update orders set status='cancelled',payment_status='cancelled',updated_at=now() where id=oid;
     end if;
     update orders set payment_session=null where id=oid and payment_status='cancelled';
   end if;
 elsif action<>'read' then raise exception 'Unknown payment action';
 end if;
 return (select (to_jsonb(o)-'request_key')||jsonb_build_object('order_items',(select jsonb_agg(x) from order_items x where x.order_id=o.id)) from orders o where id=oid);
end $$;

-- Abandoned payments, and cancelled orders whose Stripe page may still have been paid.
create function unsettled_payments() returns table(id text,payment_session text)
language sql stable security definer set search_path=public,pg_temp as $$
 select o.id,o.payment_session from orders o where o.payment_method='Card'
 and ((o.payment_status='awaiting_payment' and o.created_at<now()-interval '60 minutes')
   or (o.payment_status='cancelled' and o.payment_session is not null))
 order by o.created_at limit 50;
$$;
revoke execute on function card_payment(text,text,text),unsettled_payments() from public,anon,authenticated;
grant execute on function card_payment(text,text,text),unsettled_payments() to service_role;
