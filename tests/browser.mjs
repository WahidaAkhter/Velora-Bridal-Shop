import { chromium, firefox, webkit } from 'playwright-core';
import { loadEnv } from 'vite';
import { PRODUCTS } from '../src/data/products.js';
import assert from 'node:assert/strict';
const origin = process.env.TEST_ORIGIN || 'http://localhost:5098';
const host = new URL(loadEnv('production', '.').VITE_SUPABASE_URL).hostname;
const engine = process.env.TEST_BROWSER || 'chrome';
const browser = await ({ chrome: chromium, msedge: chromium, firefox, webkit })[engine].launch({
  ...(['chrome','msedge'].includes(engine) ? {channel:engine} : {}),
  headless: true,
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(12000);
const product = PRODUCTS.find((p) => p.id === 'gown-ward');
const variant = product.variants[0];
const uid = crypto.randomUUID();
const session = {
  access_token: 'fixture',
  refresh_token: 'fixture',
  expires_at: Date.now() / 1000 + 3600,
  token_type: 'bearer',
  user: { id: uid, email: 'staff@example.org', user_metadata: {} },
};
const order = {
  id: 'order1',
  user_id: uid,
  order_number: 'VEL-TEST',
  customer_email: 'buyer@example.org',
  status: 'pending',
  created_at: new Date().toISOString(),
  shipping_address: {
    firstName: 'Demo',
    lastName: 'Customer',
    street: '12 Example Lane',
    city: 'New York',
    state: 'NY',
    zip: '10001',
  },
  order_items: [
    {
      id: 'i',
      name: product.name,
      quantity: 1,
      price: variant.price,
      image: '/images/bridal/signature-ward.jpg',
    },
  ],
  subtotal: variant.price,
  discount: 0,
  shipping: 0,
  tax: variant.price * 0.08,
  total: variant.price * 1.08,
  payment_status: 'pending_cod',
  payment_method: 'Cash on Delivery',
};
let posted;
await page.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.origin === origin) return r.continue();
  if (u.hostname !== host) return r.abort();
  const table = u.pathname.split('/').at(-1);
  const profile = { id: uid, role: 'admin', full_name: 'Boutique staff' };
  const rows = {
    products: [{ ...product, product_variants: product.variants }],
    product_variants: product.variants.map((v) => ({ ...v, product_id: product.id })),
    orders: [
      order,
      ...[1, 2, 3, 4].map((n) => ({
        ...order,
        id: 'ex' + n,
        order_number: 'DEMO-' + n,
        status: 'delivered',
        created_at: new Date(Date.UTC(2026, 11 - n, 1)).toISOString(),
      })),
    ],
    profiles: u.searchParams.has('id') ? profile : [profile],
    user: session.user,
    get_my_tier: {},
    place_order: order,
    appointments: [
      {
        id: 'appt',
        slot_start: '2027-01-15T15:00:00Z',
        full_name: 'Fitting example',
        status: 'Confirmed',
        service: 'Bridal fitting',
      },
    ],
  };
  if (table === 'place_order') posted = r.request().postDataJSON();
  return r.fulfill({ json: rows[table] ?? [] });
});
try {
  await page.addInitScript(
    ({ host, session, product, variant }) => {
      if (location.pathname === '/admin' || location.pathname.startsWith('/account/'))
        localStorage.setItem('sb-' + host.split('.')[0] + '-auth-token', JSON.stringify(session));
      if (location.pathname === '/checkout')
        localStorage.setItem(
          'aura_cart',
          JSON.stringify([{ id: '1', quantity: 1, product, variant, productId: product.id }]),
        );
    },
    { host, session, product, variant },
  );
  await page.goto(origin + '/checkout');
  const inputs = page.locator('.address-form-grid input:not([type=checkbox])');
  await inputs.first().waitFor();
  for (let i = 0; i < (await inputs.count()); i++)
    await inputs.nth(i).fill(i === 0 ? 'buyer@example.org' : 'Test123');
  for (const name of ['Continue to Delivery', 'Continue to Payment', 'Review Order Details', 'Place order'])
    await page
      .getByRole('button', { name: new RegExp(name, 'i') })
      .first()
      .click();
  await page.locator('.order-receipt-modal').waitFor();
  assert.equal(posted.items[0].variant_id, variant.id);
  console.log('Guest browser COD passed');
  if (process.env.CAPTURE)
    await page.locator('.order-receipt-modal').screenshot({ path: '.taste-skill/receipt.png' });
  await page.goto(origin + '/admin');
  await page.locator('.desk-stats').waitFor();
  await page.getByRole('navigation').getByText('Products', { exact: true }).click();
  await page.getByText('Add product', { exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('navigation').getByText('Overview', { exact: true }).click();
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'Horizontal overflow at ' + width);
    if (process.env.CAPTURE) await page.screenshot({ path: '.taste-skill/admin' + width + '.png' });
    console.log(width, await page.evaluate(() => document.documentElement.scrollWidth));
  }
  for (const t of [
    'Orders',
    'Fittings',
    'Products',
    'Inventory',
    'Customers',
    'Categories',
    'Vouchers',
    'Reviews',
    'Subscribers',
  ])
    await page.locator('nav').getByText(t, { exact: true }).click();
  for (const tab of ['overview','orders','addresses','wishlist','appointments','vouchers']) {
    await page.goto(origin + '/account/' + tab, {waitUntil:'domcontentloaded'});
    await page.locator('.tab-link.active').first().waitFor();
    assert.equal(new URL(page.url()).pathname, '/account/' + tab);
  }
  console.log('Account tabs opened');
  for (const path of ['/delivery', '/privacy', '/terms', '/returns', '/dresses']) {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    await page.locator('main').first().waitFor();
    await page.getByText('Loading page…', {exact:true}).waitFor({state:'hidden'});
    console.log(
      path,
      await page
        .locator('main')
        .first()
        .innerText()
        .then((t) => t.slice(0, 55)),
      await page.evaluate(() => document.documentElement.scrollWidth),
    );
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(e.message, (await page.locator('body').innerText()).slice(0, 420));
  process.exitCode = 1;
} finally {
  console.log(errors.slice(0, 5));
  await browser.close();
}
