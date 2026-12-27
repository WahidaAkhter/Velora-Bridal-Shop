// Runs the real Express payment routes against the real migrations, with a stand-in for Stripe.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const db = new PGlite({ extensions: { pgcrypto } });
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
const sessions = new Map();
const byKey = new Map();
let stripeDown = false;
const listen = async (handler) => {
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const [status, json] = await handler(req, body);
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(json));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
};
const urlOf = (server) => 'http://127.0.0.1:' + server.address().port;

const stripe = await listen((req, body) => {
  assert.equal(req.headers.authorization, 'Bearer sk_test_fixture');
  if (stripeDown) return [500, { error: { type: 'api_error' } }];
  const [, id, expire] = req.url.match(/^\/v1\/checkout\/sessions(?:\/(\w+))?(\/expire)?$/);
  if (!id) {
    const key = req.headers['idempotency-key'];
    if (!byKey.has(key)) {
      const form = new URLSearchParams(body);
      const session = {
        id: 'cs_test_' + crypto.randomUUID().replaceAll('-', ''),
        status: 'open',
        payment_status: 'unpaid',
        currency: form.get('line_items[0][price_data][currency]'),
        amount_total: Number(form.get('line_items[0][price_data][unit_amount]')),
        metadata: { order_id: form.get('metadata[order_id]') },
        success_url: form.get('success_url'),
      };
      session.url = 'https://checkout.stripe.test/' + session.id;
      sessions.set(session.id, session);
      byKey.set(key, session);
    }
    return [200, byKey.get(key)];
  }
  const session = sessions.get(id);
  if (!session) return [404, { error: { code: 'resource_missing' } }];
  if (expire) {
    if (session.status !== 'open') return [400, { error: { type: 'invalid_request_error' } }];
    session.status = 'expired';
  }
  return [200, session];
});
const supabase = await listen(async (req, body) => {
  assert.equal(req.headers.apikey, 'sb_secret_fixture');
  const name = req.url.split('/').at(-1);
  const args = Object.entries(JSON.parse(body));
  try {
    await db.exec('set role service_role');
    const { rows } = await db.query(
      `select * from ${name}(${args.map(([k], i) => `${k}=>$${i + 1}`)})`,
      args.map(([, v]) => v),
    );
    return [200, name === 'unsettled_payments' ? rows : rows[0][name]];
  } catch (e) {
    return [400, { code: e.code, message: e.message }];
  } finally {
    await db.exec('reset role');
  }
});

let server;
const start = async (key) => {
  const port = await listen(() => [200, {}]).then((s) => {
    const { port: free } = s.address();
    return new Promise((done) => s.close(() => done(free)));
  });
  const child = spawn(process.execPath, ['server/server.js'], {
    env: {
      ...process.env,
      PORT: port,
      STRIPE_SECRET_KEY: key,
      STRIPE_API_BASE: urlOf(stripe),
      SUPABASE_URL: urlOf(supabase),
      SUPABASE_SECRET_KEY: 'sb_secret_fixture',
      FRONTEND_ORIGIN: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stderr.on('data', (d) => (log += d));
  await new Promise((ready, fail) => {
    child.stdout.on('data', (d) => String(d).includes('Active URL') && ready());
    child.once('exit', () => fail(Error('Server stopped: ' + log)));
  });
  return { child, base: 'http://localhost:' + port, log: () => log };
};

try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
alter default privileges in schema public grant select,insert,update,delete on tables to authenticated,anon;
alter default privileges in schema public grant execute on functions to authenticated,anon;`);
  for (const f of readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort())
    await db.exec(readFileSync('supabase/migrations/' + f, 'utf8'));
  await db.exec(`insert into products(id,name,slug,image) values('p','Ward','ward','ward.jpg');
insert into product_variants(id,name,product_id,stock,price) values('v','Pearl','p',10,100);`);
  const place = async (payment = 'card') => {
    await db.exec('set role anon');
    try {
      return (
        await one(
          `select place_order('[{"variant_id":"v","quantity":1}]','{"firstName":"A","lastName":"B","street":"Road","city":"NY","zip":"10001","country":"US","phone":"12345","email":"a@example.org"}','std',null,108,gen_random_uuid(),$1) as r`,
          [payment],
        )
      ).r;
    } finally {
      await db.exec('reset role');
    }
  };
  const stock = async () => (await one('select stock from product_variants')).stock;
  const state = async (id) => (await one('select payment_status from orders where id=$1', [id])).payment_status;

  // A live key must never switch card payment on.
  server = await start('sk_live_never');
  assert.deepEqual(await (await fetch(server.base + '/api/payments/config')).json(), { card: false });
  assert.equal((await fetch(server.base + '/api/payments/session', { method: 'POST' })).status, 503);
  server.child.kill();

  // Abandoned before Stripe opened: released when the server starts.
  const abandoned = await place();
  await db.exec("update orders set created_at=now()-interval '2 hours'");
  assert.equal(await stock(), 9);
  server = await start('sk_test_fixture');
  for (let i = 0; i < 50 && (await state(abandoned.id)) !== 'cancelled'; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(await state(abandoned.id), 'cancelled');
  assert.equal(await stock(), 10);

  const call = async (path, body, origin = server.base) => {
    const r = await fetch(server.base + '/api/payments/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify(body),
    });
    return { status: r.status, ...(await r.json()) };
  };
  const sessionOf = (url) => sessions.get(url.split('/').at(-1));

  // Paid, with double clicks and repeated confirmation.
  const order = await place();
  assert.equal(order.payment_status, 'awaiting_payment');
  assert.equal(order.payment_session, undefined);
  const [first, second] = await Promise.all([call('session', { order: order.id }), call('session', { order: order.id })]);
  assert.equal(first.url, second.url);
  const paid = sessionOf(first.url);
  assert.equal(paid.amount_total, 10800);
  assert(paid.success_url.startsWith(server.base + '/checkout?payment=success'));
  assert.equal((await call('confirm', { session: paid.id })).order.payment_status, 'awaiting_payment');
  Object.assign(paid, { status: 'complete', payment_status: 'paid' });
  for (let i = 0; i < 2; i++) {
    const { order: done } = await call('confirm', { session: paid.id });
    assert.equal(done.payment_status, 'paid');
    assert.equal(done.payment_session, undefined);
  }
  assert.equal((await call('session', { order: order.id })).order.payment_status, 'paid');
  assert.equal((await call('cancel', { order: order.id })).order.payment_status, 'paid');
  assert.equal(await stock(), 9);

  // Cancelled: stock returns once, even if repeated.
  const left = await place();
  const leftSession = sessionOf((await call('session', { order: left.id })).url);
  for (let i = 0; i < 2; i++) assert.equal((await call('cancel', { order: left.id })).order.payment_status, 'cancelled');
  assert.equal(leftSession.status, 'expired');
  assert.equal(await stock(), 9);
  assert.equal((await call('session', { order: left.id })).status, 409);

  // Paid at the same moment as cancelling: the payment wins.
  const race = await place();
  Object.assign(sessionOf((await call('session', { order: race.id })).url), { status: 'complete', payment_status: 'paid' });
  assert.equal((await call('cancel', { order: race.id })).order.payment_status, 'paid');

  // Wrong amount or another order's session is never accepted.
  const wrong = await place();
  const wrongSession = sessionOf((await call('session', { order: wrong.id })).url);
  Object.assign(wrongSession, { status: 'complete', payment_status: 'paid', amount_total: 1 });
  assert.equal((await call('confirm', { session: wrongSession.id })).status, 502);
  assert.equal(await state(wrong.id), 'awaiting_payment');
  Object.assign(wrongSession, { amount_total: 10800, metadata: { order_id: left.id } });
  assert.notEqual((await call('confirm', { session: wrongSession.id })).status, 200);
  assert.equal(await state(wrong.id), 'awaiting_payment');

  // Bad input, foreign sites, boutique orders and a Stripe outage.
  assert.equal((await call('confirm', { session: 'cs_live_abcdefghijkl' })).status, 400);
  assert.equal((await call('session', { order: 'x' })).status, 400);
  const outage = await place();
  assert.equal((await call('session', { order: outage.id }, 'https://evil.example')).status, 403);
  assert.equal((await call('session', { order: (await place('boutique')).id })).status, 409);
  stripeDown = true;
  assert.equal((await call('session', { order: outage.id })).status, 502);
  stripeDown = false;
  assert((await call('session', { order: outage.id })).url);
  assert(!server.log().includes('sk_test_fixture'));
  console.log('Passed card sessions, confirmation, cancellation, stock release, mismatches and outage checks');
} catch (e) {
  console.error(e, server?.log());
  process.exitCode = 1;
} finally {
  server?.child.kill();
  stripe.close();
  supabase.close();
  await db.close();
}
