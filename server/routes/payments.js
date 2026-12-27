import express from 'express';

// Card payments use Stripe Checkout in test mode only. Card details never reach this server.
const router = express.Router();
const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
const stripeBase = process.env.STRIPE_API_BASE || 'https://api.stripe.com';
const databaseKey = process.env.SUPABASE_SECRET_KEY?.trim() || '';
const databaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
export const cardReady = /^(sk|rk)_test_/.test(stripeKey) && !!databaseKey && !!databaseUrl;
if (stripeKey && !/^(sk|rk)_test_/.test(stripeKey))
  console.warn('[VELORA payments] Only Stripe test keys are accepted. Card payment is off.');

class PaymentError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function database(name, args = {}) {
  const response = await fetch(`${databaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: databaseKey,
      // Legacy service keys are JWTs and also need the Authorization header.
      ...(databaseKey.startsWith('ey') ? { Authorization: `Bearer ${databaseKey}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json().catch(() => null);
  if (response.ok) return body;
  if (body?.code === 'P0001') throw new PaymentError(body.message, 409);
  throw Error(`Database ${name} failed: ${response.status} ${body?.code || ''}`);
}

async function stripe(path, params, idempotencyKey) {
  const response = await fetch(`${stripeBase}/v1/checkout/sessions${path}`, {
    method: params ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: params ? new URLSearchParams(params) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw Error(`Stripe failed: ${response.status} ${body?.error?.code || body?.error?.type || ''}`);
  return body;
}

const publicOrder = (order) => {
  const { payment_session: _session, ...rest } = order;
  return rest;
};
const cents = (order) => Math.round(Number(order.total) * 100);

// Stripe is the only source of truth for whether an order was paid.
async function settle(order, session) {
  if (session.status === 'complete' && session.payment_status === 'paid') {
    if (session.metadata?.order_id !== order.id || session.amount_total !== cents(order) || session.currency !== 'usd')
      throw Error('Stripe session does not match order ' + order.id);
    return database('card_payment', { oid: order.id, action: 'paid', session: session.id });
  }
  if (session.status === 'expired')
    return database('card_payment', { oid: order.id, action: 'expired', session: session.id });
  return order;
}

function returnOrigin(req) {
  const origin = req.get('origin');
  if (origin && origin === process.env.FRONTEND_ORIGIN) return origin;
  if (origin && URL.canParse(origin) && new URL(origin).host === req.get('host')) return origin;
  throw new PaymentError('Open checkout from the boutique website.', 403);
}

const handle = (fn) => async (req, res) => {
  if (!cardReady) return res.status(503).json({ error: 'Card payment is not set up.' });
  try {
    res.json(await fn(req));
  } catch (error) {
    if (error instanceof PaymentError) return res.status(error.status).json({ error: error.message });
    console.error('[VELORA payments]', error.message);
    res.status(502).json({ error: 'Card payment is unavailable. Please try again.' });
  }
};
const orderId = (req) => {
  const id = req.body?.order;
  if (typeof id !== 'string' || !/^ord-[0-9a-f-]{36}$/.test(id)) throw new PaymentError('Order unavailable');
  return id;
};

router.get('/config', (_req, res) => res.json({ card: cardReady }));

router.post('/session', handle(async (req) => {
  const origin = returnOrigin(req);
  let order = await database('card_payment', { oid: orderId(req) });
  if (order.payment_session) {
    const current = await stripe('/' + order.payment_session);
    if (current.status === 'open') return { url: current.url };
    order = await settle(order, current);
  }
  if (order.payment_status === 'paid') return { order: publicOrder(order) };
  if (order.payment_status !== 'awaiting_payment') throw new PaymentError('This order is no longer awaiting payment.', 409);
  const params = {
    mode: 'payment',
    'payment_method_types[0]': 'card',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(cents(order)),
    'line_items[0][price_data][product_data][name]': 'VELORA order ' + order.order_number,
    'metadata[order_id]': order.id,
    success_url: origin + '/checkout?payment=success&session_id={CHECKOUT_SESSION_ID}',
    cancel_url: origin + '/checkout?payment=cancelled&order=' + order.id,
  };
  if (order.customer_email) params.customer_email = order.customer_email;
  // One session per order: a double click gets the same page back. The sweep closes it after an hour.
  const session = await stripe('', params, 'velora-' + order.id);
  await database('card_payment', { oid: order.id, action: 'open', session: session.id });
  return { url: session.url };
}));

router.post('/confirm', handle(async (req) => {
  const id = req.body?.session;
  if (typeof id !== 'string' || !/^cs_test_[A-Za-z0-9]{10,200}$/.test(id)) throw new PaymentError('Payment reference is invalid.');
  const session = await stripe('/' + id);
  if (!session.metadata?.order_id) throw new PaymentError('Payment reference is invalid.');
  const order = await database('card_payment', { oid: session.metadata.order_id });
  return { order: publicOrder(await settle(order, session)) };
}));

router.post('/cancel', handle(async (req) => {
  const order = await database('card_payment', { oid: orderId(req) });
  if (order.payment_status !== 'awaiting_payment') return { order: publicOrder(order) };
  return { order: publicOrder(await release(order)) };
}));

async function release(order) {
  if (!order.payment_session)
    return database('card_payment', { oid: order.id, action: 'expired' });
  let session = await stripe('/' + order.payment_session);
  // Expiring fails if the customer paid a moment ago, so read the session again either way.
  if (session.status === 'open') {
    await stripe(`/${session.id}/expire`, {}).catch(() => {});
    session = await stripe('/' + session.id);
  }
  return settle(order, session);
}

// Return stock from abandoned payments and pick up payments whose browser never came back.
export async function sweep() {
  if (!cardReady) return;
  try {
    for (const { id } of await database('unsettled_payments')) {
      try {
        await release(await database('card_payment', { oid: id }));
      } catch (error) {
        console.error('[VELORA payments] sweep', id, error.message);
      }
    }
  } catch (error) {
    console.error('[VELORA payments] sweep', error.message);
  }
}

export default router;
