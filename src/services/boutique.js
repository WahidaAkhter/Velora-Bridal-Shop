import { supabase } from '../lib/supabaseClient';

export async function unwrap(request) {
  if (!request) throw Error('The boutique is offline. Please try again later.');
  const { data, error } = await request;
  if (error) throw error;
  return data;
}
export const rpc = (name, args) => unwrap(supabase?.rpc(name, args));
export function feedback(e) {
  if (e.code === 'P0001') return e.message;
  if (e.code === '23505') return 'This entry already exists. Refresh and try again.';
  return 'Could not confirm this change. Check your connection and retry.';
}
export const orderView = (o) => ({
  ...o,
  orderNumber: o.order_number,
  date: o.created_at.slice(0, 10),
  shippingAddress: o.shipping_address,
  paymentMethod: o.payment_method,
  paymentStatus: o.payment_status,
  trackingNumber: o.tracking_number,
  voucherCode: o.voucher_code,
  items: o.order_items.map((i) => ({ ...i, variantName: i.variant_name })),
});
export const fittingView = (a) => ({
  ...a,
  location: a.boutique_location,
  appointmentDate: new Date(a.slot_start).toLocaleDateString('en-US', {
    timeZone: 'America/New_York',
    dateStyle: 'long',
  }),
  timeSlot:
    new Date(a.slot_start).toLocaleTimeString('en-US', { timeZone: 'America/New_York', timeStyle: 'short' }) +
    ' ET',
});
export const addressView = (a) => ({
  ...a,
  isDefault: a.is_default,
  firstName: a.first_name,
  lastName: a.last_name,
});
export const ownerRows = (table, id, fields = '*') =>
  unwrap(supabase.from(table).select(fields).eq('user_id', id).order('created_at', { ascending: false }));

// Serialize writes per section so a slow response cannot undo a newer edit.
const queues = new Map();
export function persist(user_id, section, content) {
  const key = user_id + section;
  const pending = (queues.get(key) || Promise.resolve())
    .catch(() => {})
    .then(() => unwrap(supabase.from('boutique_state').upsert({ user_id, section, content })));
  queues.set(key, pending);
  return pending;
}
export async function readSection(user_id, section) {
  await queues.get(user_id + section)?.catch(() => {});
  const row = await unwrap(
    supabase
      .from('boutique_state')
      .select('content')
      .eq('user_id', user_id)
      .eq('section', section)
      .maybeSingle(),
  );
  return row?.content;
}
export async function checkout(cart, shipping, method, code, total) {
  const payload = {
    items: cart.map((i) => ({ variant_id: i.variant.id, quantity: i.quantity, look: i.look })),
    shipping,
    shipping_method: method,
    voucher_code: code ?? null,
    expected_total: Number(total.toFixed(2)),
  };
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)));
  const key = 'cod:' + Array.from(new Uint8Array(digest)).join('-');
  const attempt = sessionStorage.getItem(key) || crypto.randomUUID();
  sessionStorage.setItem(key, attempt);
  const order = await rpc('place_order', { ...payload, attempt });
  sessionStorage.removeItem(key);
  return orderView(order);
}
