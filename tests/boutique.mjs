import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite({ extensions: { pgcrypto } });
const exec = (sql) => db.exec(sql);
const one = async (sql) => (await db.query(sql)).rows[0];
const uid = '11111111-1111-4111-8111-111111111111';
try {
  await exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
alter default privileges in schema public grant select,insert,update,delete on tables to authenticated,anon;
alter default privileges in schema public grant execute on functions to authenticated,anon;`);
  for (const f of readdirSync('supabase/migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await exec(readFileSync('supabase/migrations/' + f, 'utf8'));
  await exec(`insert into auth.users values('${uid}','buyer@example.org','{"role":"admin"}');
insert into products(id,name,slug,image) values('p','Ward','ward','ward.jpg');
insert into product_variants(id,name,product_id,stock,price) values('v','Pearl','p',3,100);
set role anon;`);
  const order = `select place_order('[{"variant_id":"v","quantity":1}]','{"firstName":"A","lastName":"B","street":"Road","city":"NY","zip":"10001","country":"US","phone":"12345","email":"a@example.org"}','std','VELORA20',86.40,'${uid}','boutique') as receipt`;
  await assert.rejects(one(order.replace('86.40', '1.00')), /Prices changed/);
  const { receipt } = await one(order);
  assert.equal(receipt.total, 86.4);
  assert.equal(receipt.payment_status, 'pay_at_boutique');
  await assert.rejects(one(order.replace("'boutique'", "'Cash on Delivery'")), /payment method/);
  for (const sql of [
    `select card_payment('${receipt.id}','paid')`,
    'select * from unsettled_payments()',
    "select create_order_internal('[]','{}','std',null,'x')",
  ])
    await assert.rejects(one(sql), /permission denied/);
  assert.equal((await one(order)).receipt.id, receipt.id);
  assert.equal((await one('select stock from product_variants')).stock, 2);
  await assert.rejects(
    one(order.replace('quantity":1', 'quantity":9').replace(uid, crypto.randomUUID())),
    /Insufficient/,
  );
  const book = `select book_fitting(current_date+5,'10:00','{"name":"Ada","email":"a@example.org","phone":"123","service":"VIP Champagne Suite Styling"}') as id`;
  const { id } = await one(book);
  await assert.rejects(one(book.replace('10:00', '11:30')), /another time/);
  await exec(`set role authenticated;set app.uid='${uid}'`);
  assert.equal((await one('select is_admin() as staff')).staff, false);
  await assert.rejects(exec("update profiles set role='admin'"), /permission/);
  assert.equal(await one('select * from orders'), undefined);
  const cancel = `select manage_order('${receipt.id}','cancelled')`;
  await assert.rejects(one(cancel), /unavailable/);
  await exec("reset role; update profiles set role='admin';set role authenticated");
  await one(cancel);
  await assert.rejects(one(cancel), /status/);
  assert.equal((await one('select stock from product_variants')).stock, 3);
  await one(`select close_fitting('${id}','Confirmed')`)
  await one(`select book_fitting(current_date+6,'14:00','{}','${id}')`)
  await one(`select close_fitting('${id}','Cancelled')`);
  await one(book);
  const personal = order.replace(uid, crypto.randomUUID());
  const mine = (await one(personal)).receipt;
  await one(
    `select save_address(null,'{"firstName":"A","lastName":"B","street":"Street","city":"NY","zip":"10001","country":"US","state":"NY"}')`,
  );
  assert.equal((await one('select is_default from addresses')).is_default, true);
  await exec(
    "insert into boutique_state(section,content) values('cart','[]');insert into product_reviews(product_id,author,rating,comment)values('p','Buyer',4,'Nice');select subscribe('Buyer@example.org');select subscribe('buyer@example.org')",
  );
  await one(
    `select new_listing('{"name":"New","slug":"new","image":"sample","category":"bridal","category_name":"Bridal","price":100,"stock":1}')`,
  );
  assert.equal((await one('select count(*) as n from newsletter')).n, 1);
  const act = (id, action) => one(`select manage_order('${id}','${action}','TRACK','Courier')`);
  const card = (await one(order.replace(uid, crypto.randomUUID()).replace("'boutique'", "'card'"))).receipt;
  assert.equal(card.payment_status, 'awaiting_payment');
  await assert.rejects(act(card.id, 'confirmed'), /not been completed/);
  await assert.rejects(act(card.id, 'paid'), /status/);
  await exec(
    `reset role;select card_payment('${card.id}','open','cs_1');select card_payment('${card.id}','paid','cs_1');set role authenticated`,
  );
  await act(card.id, 'cancelled');
  const paymentOf = async (id) => (await one(`select payment_status from orders where id='${id}'`)).payment_status;
  assert.equal(await paymentOf(card.id), 'refund_due');
  await act(card.id, 'refunded');
  assert.equal(await paymentOf(card.id), 'refunded');
  await act(mine.id, 'confirmed');
  await act(mine.id, 'in_production');
  await assert.rejects(act(mine.id, 'shipped'), /boutique payment/);
  for (const action of [
    'paid',
    'shipped',
    'delivered',
    'Requested',
    'Approved',
    'Received',
  ])
    await act(mine.id, action);
  assert.equal(
    (await one(`select return_status from orders where id='${mine.id}'`)).return_status,
    'Received',
  );
  await exec("reset role;update profiles set role='customer';set role authenticated");
  assert.equal(await one('select * from product_reviews'), undefined);
  await exec("set app.uid='22222222-2222-4222-8222-222222222222'");
  for (const table of ['boutique_state', 'addresses', 'orders', 'newsletter'])
    assert.equal(await one('select * from ' + table), undefined);
  console.log(
    'Passed address, saved state isolation, moderation, newsletter, listing, shipping and return checks',
  );
  console.log(
    'Passed migrations, guest checkout, payment states, price rollback, inventory, retries, fitting conflicts, permissions and cancellation',
  );
} catch (e) {
  console.error(e.message, e.where, e.position);
  process.exitCode = 1;
} finally {
  await db.close();
}
