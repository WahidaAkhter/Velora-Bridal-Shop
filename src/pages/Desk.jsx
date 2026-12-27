import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/useApp';
import { supabase as db } from '../lib/supabaseClient';
import { unwrap, rpc, feedback, fittingView, paymentLabel } from '../services/boutique';

const sections = {
  Overview: '',
  Orders: 'orders',
  Fittings: 'appointments',
  Products: 'products',
  Inventory: 'product_variants',
  Categories: 'categories',
  Customers: 'profiles',
  Vouchers: 'vouchers',
  Reviews: 'product_reviews',
  Subscribers: 'newsletter',
};
const editable = {
  Products: ['name', 'slug', 'image', 'category', 'category_name', 'collection', 'description'],
  Inventory: ['product_id', 'name', 'size', 'color', 'sku', 'price', 'stock'],
  Vouchers: ['code', 'type', 'value', 'min_spend', 'expires_on', 'description', 'active', 'advertised'],
};
const money = (n) => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const next = {
  pending: 'confirmed',
  confirmed: 'in_production',
  in_production: 'shipped',
  shipped: 'delivered',
};
const label = (k) => k[0].toUpperCase() + k.slice(1).replaceAll('_', ' ');
const keyFor = (tab) => (tab === 'Vouchers' ? 'code' : tab === 'Subscribers' ? 'email' : 'id');
async function all(table) {
  const rows = [];
  for (let start = 0; ; start += 500) {
    const key = table === 'vouchers' ? 'code' : table === 'newsletter' ? 'email' : 'id';
    const page = await unwrap(
      db
        .from(table)
        .select(
          table === 'orders'
            ? '*,order_items(*)'
            : table === 'products'
              ? 'id,name,slug,image,category,category_name,collection,description,created_at'
              : '*',
        )
        .order('created_at', { ascending: false })
        .order(key)
        .range(start, start + 499),
    );
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
function Overview({ data: d, go }) {
  const sales = d.Orders.filter((o) => o.status === 'delivered' && o.return_status !== 'Received');
  const pending = d.Orders.filter((o) => o.status === 'pending' && o.payment_status !== 'awaiting_payment');
  const low = d.Inventory.filter((v) => v.stock <= 3);
  const booked = d.Fittings.filter((a) => ['Pending','Confirmed'].includes(a.status)).sort((a, b) =>
    a.slot_start.localeCompare(b.slot_start),
  );
  const sold = new Map();
  for (const o of sales)
    for (const i of o.order_items) sold.set(i.name, (sold.get(i.name) || 0) + i.quantity);
  const best = [...sold].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const [asOf] = useState(() => Date.now());
  const months = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(asOf);
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() - 5 + i);
    const key = date.toISOString().slice(0, 7);
    return [key, sales.filter((o) => o.created_at.startsWith(key)).reduce((a, o) => a + o.total, 0)];
  });
  return (
    <>
      <section className="desk-stats">
        {[
          ['Delivered sales', money(sales.reduce((a, o) => a + o.total, 0)), 'Orders'],
          ['Orders', d.Orders.length, 'Orders'],
          ['Customers', d.Customers.filter((p) => p.role === 'customer').length, 'Customers'],
          ['Low stock · ≤3', low.length, 'Inventory'],
        ].map(([title, n, t]) => (
          <button key={title} onClick={() => go(t, t === 'Inventory' ? 'low stock' : '')}>
            {title}
            <strong>{n}</strong>
          </button>
        ))}
      </section>
      <div className="desk-grid">
        <section>
          <h2>Awaiting confirmation · {pending.length}</h2>
          {pending.slice(0, 5).map((o) => (
            <button className="desk-line" key={o.id} onClick={() => go('Orders', o.order_number)}>
              {o.order_number}
              <b>{money(o.total)}</b>
            </button>
          ))}
          {!pending.length && <p>All orders reviewed.</p>}
          <button onClick={() => go('Orders')}>View orders →</button>
        </section>
        <section>
          <h2>Fitting diary · New York</h2>
          {booked.slice(0, 5).map((a) => (
            <button className="desk-line" key={a.id} onClick={() => go('Fittings', a.full_name)}>
              {a.full_name}
              <span>
                {fittingView(a).appointmentDate} · {fittingView(a).timeSlot} · {a.status}
              </span>
            </button>
          ))}
          {!booked.length && <p>No upcoming requests or reservations.</p>}
          <button onClick={() => go('Fittings')}>Manage fittings →</button>
        </section>
        <section>
          <h2>Delivered sales by order month</h2>
          {months.map(([m, n]) => (
            <div className="desk-bar" key={m}>
              {m}
              <span style={{ width: (n / Math.max(1, ...months.map((x) => x[1]))) * 100 + '%' }} />
              <b>{money(n)}</b>
            </div>
          ))}
          <small>USD · excluding received returns</small>
        </section>
        <section>
          <h2>Best sellers · delivered units</h2>
          {best.map(([name, n]) => (
            <p key={name} className="desk-line">
              {name}
              <b>{n}</b>
            </p>
          ))}
          {!best.length && <p>Sales appear after delivery.</p>}
        </section>
      </div>
    </>
  );
}
function Editor({ tab, row, products, save, close, busy }) {
  const fields = tab === 'Products' && !row.id ? [...editable.Products, 'price', 'stock'] : editable[tab];
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, [dialog]);
  return (
    <dialog ref={dialog} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          for (const k of fields)
            if (['price', 'stock', 'value', 'min_spend'].includes(k)) values[k] = Number(values[k]);
          if (tab === 'Vouchers') {
            values.active = !!values.active;
            values.advertised = !!values.advertised;
            values.code = values.code.trim().toUpperCase();
            values.expires_on ||= null;
          }
          save(values);
        }}
      >
        <h2>
          {row[keyFor(tab)] ? 'Edit' : 'Add'} · {tab}
        </h2>
        {fields.map((k) => (
          <label key={k}>
            {label(k)}
            {k === 'product_id' ? (
              <select required name={k} defaultValue={row[k]} disabled={!!row.id}>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.slug}
                  </option>
                ))}
              </select>
            ) : k === 'type' ? (
              <select name={k} defaultValue={row.type}>
                {['percentage', 'fixed', 'shipping'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            ) : ['active', 'advertised'].includes(k) ? (
              <input name={k} type="checkbox" defaultChecked={row[k] ?? k === 'active'} />
            ) : (
              <input
                name={k}
                defaultValue={row[k] ?? ''}
                readOnly={k === 'code' && !!row.code}
                required={!['size', 'color', 'sku', 'expires_on', 'description', 'collection'].includes(k)}
                type={
                  k === 'expires_on'
                    ? 'date'
                    : ['price', 'value', 'stock', 'min_spend'].includes(k)
                      ? 'number'
                      : 'text'
                }
                min="0"
                step={k === 'stock' ? 1 : 0.01}
                pattern={k === 'slug' ? '[a-z0-9]+(-[a-z0-9]+)*' : undefined}
              />
            )}
          </label>
        ))}
        <button disabled={busy} className="solid">
          Save
        </button>{' '}
        <button type="button" onClick={close}>
          Cancel
        </button>
      </form>
    </dialog>
  );
}
  async function load() {
    const entries = await Promise.all(
      Object.entries(sections)
        .filter(([k, t]) => t && k !== 'Categories')
        .map(async ([k, t]) => [k, await all(t)]),
    );
    const result = Object.fromEntries(entries);
    result.Categories = [...new Set(result.Products.map((p) => p.category))].map((id) => ({
      id,
      name: result.Products.find((p) => p.category === id).category_name,
      count: result.Products.filter((p) => p.category === id).length,
    }));
    return result;
  }

export default function Desk() {
  const { user, logoutUser } = useApp();
  const [data, setData] = useState(null),
    [tab, setTab] = useState('Overview'),
    [q, setQ] = useState(''),
    [edit, setEdit] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [limit, setLimit] = useState(30);
  const staff = user.role === 'admin';
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (fn) {
        await fn();
        setEdit(null);
      }
      setData(await load());
    } catch (e) {
      const msg = e.code === '23514' ? 'Check the amount and allowed range.' : feedback(e);
      setError(msg);
      if (edit) window.alert(msg);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if(!staff)return
    let active=true
    load().then(rows=>{if(active)setData(rows)}).catch(e=>{if(active)setError(feedback(e))})
    return ()=>{active=false}
  }, [staff, user.id]);
  function go(t, search = '') {
    setTab(t);
    setQ(search || '');
    setLimit(30);
    setEdit(null);
  }
  if (!staff)
    return (
      <main className="desk">
        <h1>VELORA · Boutique desk</h1>
        <p>Sign in with a staff account to manage the boutique.</p>
        <Link to="/account/overview">Go to account</Link>
      </main>
    );
  const table = sections[tab],
    key = keyFor(tab);
  const product = (id) => data.Products.find((p) => p.id === id);
  const rows = (data?.[tab] || []).filter(
    (r) =>
      !q ||
      (q === 'low stock'
        ? r.stock <= 3
        : JSON.stringify([r, product(r.product_id)?.name])
            .toLowerCase()
            .includes(q.toLowerCase())),
  );
  function save(values) {
    run(() => {
      if (edit[key]) return unwrap(db.from(table).update(values).eq(key, edit[key]).select(key).single());
      if (tab === 'Products') return rpc('new_listing', { details: values });
      return unwrap(
        db.from(table).insert(tab === 'Inventory' ? { ...values, id: crypto.randomUUID() } : values),
      );
    });
  }
  function render(r) {
    const action = (title, fn) => (
      <button disabled={busy} onClick={() => run(fn)}>
        {title}
      </button>
    );
    const remove = () =>
      action('Delete', async () => {
        if (confirm('Delete this entry permanently?'))
          await unwrap(db.from(table).delete().eq(key, r[key]).select(key).single());
      });
    if (tab === 'Orders') {
      const move = (state) => () =>
        rpc('manage_order', {
          oid: r.id,
          action: state,
          ...(state === 'shipped' ? { shipper: prompt('Carrier'), tracking: prompt('Tracking number') } : {}),
        });
      const a = r.shipping_address;
      return (
        <>
          <div>
            <b>{r.order_number || r.id}</b>
            <p>
              {r.customer_email} · {r.created_at.slice(0, 10)}
            </p>
            <details>
              <summary>Delivery and items</summary>
              {[
                a.firstName,
                a.lastName,
                a.street,
                a.city,
                a.state,
                a.zip,
                a.country,
                a.phone,
                r.shipping_service,
                r.carrier,
                r.tracking_number,
              ]
                .filter(Boolean)
                .join(' · ')}
              {r.order_items.map((i) => (
                <p key={i.id}>
                  {i.quantity} × {i.name} · {i.variant_name} · {money(i.price)}
                </p>
              ))}
            </details>
          </div>
          <span>
            {label(r.status)} · {r.payment_method} · {paymentLabel(r.payment_status)} {r.return_status}
          </span>
          <b>{money(r.total)}</b>
          <div>
            {r.payment_status === 'pay_at_boutique' &&
              action('Record payment', () => confirm('Has the customer paid ' + money(r.total) + '?') && move('paid')())}
            {r.payment_status === 'refund_due' &&
              action('Mark refunded', () => confirm('Refund already sent in Stripe or at the boutique?') && move('refunded')())}
            {next[r.status] &&
              r.payment_status !== 'awaiting_payment' &&
              !(r.status === 'in_production' && r.payment_status === 'pay_at_boutique') &&
              action(
                r.status === 'shipped'
                  ? r.payment_status === 'pending_cod' ? 'Confirm delivery & cash' : 'Confirm delivery'
                  : label(next[r.status]),
                move(next[r.status]),
              )}
            {['pending', 'confirmed', 'in_production'].includes(r.status) &&
              action('Cancel', () => confirm('Cancel and restock?') && move('cancelled')())}
            {r.return_status === 'Requested' && (
              <>
                {action('Approve return', move('Approved'))}
                {action('Decline', move('Declined'))}
              </>
            )}
            {r.return_status === 'Approved' && action('Mark received', move('Received'))}
          </div>
        </>
      );
    }
    if (tab === 'Fittings') {
      const a = fittingView(r);
      return (
        <>
          <div>
            {r.full_name}
            <p>
              {r.phone} · {r.email}
            </p>
            {r.service}
          </div>
          <span>
            {a.appointmentDate} · {a.timeSlot}
          </span>
          {r.status}
          <div>
            {['Pending','Confirmed'].includes(r.status) && (
              <>
                {action('Reschedule', () =>
                  rpc('book_fitting', {
                    existing: r.id,
                    day: prompt('Date YYYY-MM-DD'),
                    slot: prompt('New York time · 10:00, 11:30, 14:00 or 16:00'),
                    details: {},
                  }),
                )}
                {r.status==='Pending'?action('Approve',()=>rpc('close_fitting',{aid:r.id,outcome:'Confirmed'})):action('Complete', () => rpc('close_fitting', { aid: r.id, outcome: 'Completed' }))}
                {action(
                  'Cancel',
                  () =>
                    confirm('Cancel appointment?') &&
                    rpc('close_fitting', { aid: r.id, outcome: 'Cancelled' }),
                )}
              </>
            )}
          </div>
        </>
      );
    }
    if (tab === 'Customers') {
      const orders = data.Orders.filter((o) => o.user_id === r.id);
      return (
        <>
          <div>
            {r.full_name || 'Unnamed customer'}
            <p>{r.phone}</p>
          </div>
          {r.role}
          <span>{orders.length} orders</span>
          <button onClick={() => go('Orders', r.id)}>Purchase history</button>
        </>
      );
    }
    if (tab === 'Categories')
      return (
        <>
          {r.name}
          <span>{r.id}</span>
          <span>{r.count} listings</span>
          {action('Rename', () => {
            const name = prompt('Category display name', r.name)?.trim();
            if (name) return unwrap(db.from('products').update({ category_name: name }).eq('category', r.id));
          })}
        </>
      );
    if (tab === 'Reviews')
      return (
        <>
          <div>
            {product(r.product_id)?.name} · {r.author}
            <p>{r.comment}</p>
          </div>
          {r.rating + ' / 5'}
          <span>{r.approved ? 'Published' : 'Pending'}</span>
          <div>
            {action(r.approved ? 'Hide' : 'Approve', () =>
              unwrap(db.from(table).update({ approved: !r.approved }).eq('id', r.id)),
            )}
            {remove()}
          </div>
        </>
      );
    if (tab === 'Subscribers')
      return (
        <>
          {r.email}
          <span>{r.created_at.slice(0, 10)}</span>
          <span />
          {remove()}
        </>
      );
    return (
      <>
        <div>
          {r.image && <img src={r.image} alt="" />}
          {r.product_id && <p>{product(r.product_id)?.name}</p>}
          {r.name || r.code}
          <p>{r.collection || r.description?.slice(0, 55) || r.sku}</p>
        </div>
        <span>{r.category_name || [r.size, r.color].filter(Boolean).join(' · ') || r.type}</span>
        <span>
          {tab === 'Inventory' ? (
            money(r.price) + ' · ' + r.stock + ' left'
          ) : tab === 'Products' ? (
            <button onClick={() => go('Inventory', r.id)}>Stock & prices</button>
          ) : (
            r.value + ' · ' + (r.active ? 'Active' : 'Disabled') + ' · ' + (r.expires_on || 'No expiry')
          )}
        </span>
        <div>
          <button onClick={() => setEdit(r)}>Edit</button>
          {remove()}
        </div>
      </>
    );
  }
  return (
    <main className="desk">
      <header>
        <Link to="/">VELORA</Link> Boutique desk <button onClick={logoutUser}>Sign out</button>
      </header>
      <nav>
        {Object.keys(sections).map((t) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>
            {t}
          </button>
        ))}
      </nav>
      <div className="desk-line">
        <h1>{tab}</h1>
        <button disabled={busy} onClick={() => run()}>
          {busy ? 'Updating…' : 'Refresh'}
        </button>
        {editable[tab] && data && (
          <button className="solid" onClick={() => setEdit({})}>
            Add {tab === 'Inventory' ? 'variant' : tab.slice(0, -1).toLowerCase()}
          </button>
        )}
      </div>
      {!data&&!error&&<p role="status">Loading boutique records…</p>}
      {error && <p role="alert">{error}</p>}
      {data &&
        (tab === 'Overview' ? (
          <Overview data={data} go={go} />
        ) : (
          <>
            <div className="desk-line">
              <input
                type="search"
                aria-label={'Search ' + tab}
                placeholder={'Search ' + tab.toLowerCase()}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {tab === 'Inventory' && <button onClick={() => setQ('low stock')}>Low stock</button>}
              <span>{rows.length} results</span>
            </div>
            {!rows.length && <p>No matching {tab.toLowerCase()}.</p>}
            {rows.slice(0, limit).map((r) => (
              <article key={r[key]}>{render(r)}</article>
            ))}
            {rows.length > limit && <button onClick={() => setLimit(limit + 30)}>Show more</button>}
            {edit && (
              <Editor
                tab={tab}
                products={data.Products}
                row={edit}
                busy={busy}
                close={() => setEdit(null)}
                save={save}
              />
            )}
          </>
        ))}
    </main>
  );
}
