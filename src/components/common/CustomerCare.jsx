import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rpc } from '../../services/boutique';
const pages = {
  delivery: [
    'Delivery',
    'Choose a delivery method at checkout. Standard delivery costs $5 and is free on orders of $100 or more. Priority costs $15. Eco delivery is free. Delivery estimates exclude time spent making or altering a gown.',
    'Pay the USD total by card at checkout, or reserve your order and pay at the boutique before we dispatch it. Card payment is currently a demonstration and no money is charged. Signed-in customers can find shipment details in Order History once the boutique dispatches the order.',
  ],
  returns: [
    'Cancellations and returns',
    'Cancel a pending order in Order History. Once your gown enters preparation, contact the boutique to discuss changes.',
    'For delivered purchases, choose Request return in Order History. Wait for approval and instructions before sending anything back. Guests should keep their receipt and quote the order number when contacting the boutique.',
  ],
  privacy: [
    'Privacy',
    'We use your contact and delivery details to manage orders and fittings. Card details are entered on Stripe and are never seen or stored by the boutique. Signed-in customers can save addresses, shopping bags, wishlists and recent stylist messages across devices. Guest bags use browser storage.',
    'Stylist questions and recent messages may be processed by an external AI provider. Avoid sharing private details in chat. Approved reviews display the name you submit. Newsletter signup records your email separately.',
  ],
  terms: [
    'Shopping terms',
    'The final checkout shows prices in USD, delivery fees and estimated tax. The boutique confirms availability when you submit the order. Other currency displays are estimates.',
    'Confirm fabric, measurements, alterations and accessories with a stylist. Only items listed in your bag are included in the order.',
  ],
};
export function CareLinks() {
  const [status, setStatus] = useState('');
  return (
    <>
      <nav className="care-links" aria-label="Customer care">
        {Object.entries(pages).map(([path, [title]]) => (
          <Link key={path} to={'/' + path}>
            {title}
          </Link>
        ))}
      </nav>
      <form
        className="letters"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setStatus('Saving…');
          try {
            await rpc('subscribe', { address: form.elements.email.value });
            form.reset();
            setStatus('You’re on the list.');
          } catch {
            setStatus('Could not subscribe. Please retry.');
          }
        }}
      >
        <label htmlFor="newsletter">Collection news and fitting events</label>
        <input
          id="newsletter"
          name="email"
          type="email"
          maxLength={254}
          placeholder="Email address"
          required
        />
        <button disabled={status === 'Saving…'}>Subscribe</button>
        <span role="status">{status}</span>
      </form>
    </>
  );
}
export function CustomerCare({ page }) {
  const [title, ...text] = pages[page];
  return (
    <article className="care-page">
      <h1>{title}</h1>
      {text.map((t) => (
        <p key={t} style={{ marginBlock: 24 }}>
          {t}
        </p>
      ))}
      <Link to="/account/orders">Order history →</Link>
    </article>
  );
}
