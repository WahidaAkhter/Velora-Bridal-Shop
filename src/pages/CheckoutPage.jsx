import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/useApp';
import { PageBackBar } from '../components/common/PageBackBar';
import { Check, CreditCard, Truck, MapPin, Lock, ArrowLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { cardAvailable, confirmCardPayment, cancelCardPayment, feedback } from '../services/boutique';

// Stripe opens on its own page, so keep the typed address for a customer who comes back unpaid.
const FORM_KEY = 'checkout:form';
const savedForm = () => {
  try {
    return JSON.parse(sessionStorage.getItem(FORM_KEY));
  } catch {
    return null;
  }
};
const celebrate = () => {
  try {
    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
  } catch { /* Animation is optional after a confirmed order. */ }
};

export const CheckoutPage = () => {
  const {
    restoringBag,
    cartItems,
    getCartSubtotal,
    getVoucherDiscount,
    getShippingCost,
    getTax,
    getGiftCardCredit,
    getCartTotal,
    appliedVoucher,
    appliedGiftCard,
    shippingMethod,
    setShippingMethod,
    user,
    addAddress,
    placeOrder,
    finishOrder,
    formatPrice,
    showToast,
    selectedOrderDetails,
    isSupabaseConfigured,
  } = useApp();

  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returning = params.get('payment');
  const settled = useRef(false);
  const [returnError, setReturnError] = useState('');

  const settleReturn = async () => {
    setReturnError('');
    try {
      const order =
        returning === 'success'
          ? await confirmCardPayment(params.get('session_id'))
          : await cancelCardPayment(params.get('order'));
      if (order.paymentStatus === 'paid') {
        sessionStorage.removeItem(FORM_KEY);
        finishOrder(order);
        celebrate();
        return;
      }
      showToast(
        order.paymentStatus === 'refund_due'
          ? 'This order was cancelled before payment finished. Contact the boutique about your refund.'
          : 'Card payment was not completed. Your bag is still here.',
        'info',
      );
      navigate('/checkout', { replace: true });
    } catch (e) {
      setReturnError(feedback(e));
    }
  };
  useEffect(() => {
    if (restoringBag || !returning || settled.current) return;
    settled.current = true;
    settleReturn();
  });

  useEffect(() => {
    if (!returning && !restoringBag && cartItems.length === 0 && !selectedOrderDetails) {
      showToast('Your bag is empty. Please add items before checking out.', 'info');
      navigate('/dresses', { replace: true });
    }
  }, [returning, restoringBag, cartItems.length, selectedOrderDetails, navigate, showToast]);

  const [step, setStep] = useState(1); // 1: Address, 2: Shipping, 3: Payment, 4: Review
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cardReady, setCardReady] = useState(null);
  const [chosenPayment, setPayment] = useState(null);
  useEffect(() => {
    cardAvailable().then(setCardReady);
  }, []);
  const payment = chosenPayment || (cardReady ? 'card' : 'boutique');

  // Shipping Address Form State
  const defaultAddr = (user?.addresses || []).find((a) => a.isDefault) || user?.addresses?.[0] || {};
  const [selectedAddrId, setSelectedAddrId] = useState(defaultAddr.id || 'custom');

  const initialEmail = user?.email && user.email !== 'eleanor.vance@example.com' ? user.email : '';

  const [formData, setFormData] = useState(() => savedForm() || {
    email: null,
    firstName: defaultAddr.firstName || '',
    lastName: defaultAddr.lastName || '',
    street: defaultAddr.street || '',
    city: defaultAddr.city || '',
    state: defaultAddr.state || '',
    zip: defaultAddr.zip || '',
    country: defaultAddr.country || 'United States',
    phone: defaultAddr.phone || '',
    saveAddress: false,
  });

  const displayEmail = formData.email !== null ? formData.email : initialEmail;

  const handleProceedToReview = () => setStep(4);

  const handleSelectAddress = (addr) => {
    setSelectedAddrId(addr.id);
    setFormData((prev) => ({
      ...prev,
      firstName: addr.firstName,
      lastName: addr.lastName,
      street: addr.street,
      city: addr.city,
      state: addr.state,
      zip: addr.zip,
      country: addr.country,
      phone: addr.phone || '',
    }));
  };

  const handleCompleteOrder = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const effectiveEmail = displayEmail.trim();
      const res = await placeOrder({
        payment,
        shippingAddress: {
          firstName: formData.firstName,
          lastName: formData.lastName,
          street: formData.street,
          city: formData.city,
          state: formData.state,
          zip: formData.zip,
          country: formData.country,
          phone: formData.phone,
          email: effectiveEmail,
        },
      });

      if (res) {
        if (user.id && formData.saveAddress)
          await addAddress({ ...formData, title: formData.city, isDefault: false });
        if (res.redirect) {
          sessionStorage.setItem(FORM_KEY, JSON.stringify({ ...formData, saveAddress: false }));
          window.location.assign(res.redirect);
          return;
        }
        sessionStorage.removeItem(FORM_KEY);
        celebrate();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const subtotal = getCartSubtotal();
  const discount = getVoucherDiscount();
  const shippingCost = getShippingCost();
  const tax = getTax();
  const giftCredit = getGiftCardCredit();
  const total = getCartTotal();

  if (restoringBag)
    return (
      <p role="status" className="care-page">
        Restoring your bag…
      </p>
    );
  if (returning)
    return (
      <div className="care-page" role="status">
        {returnError ? (
          <>
            <h1>We could not check your payment</h1>
            <p style={{ marginBlock: 24 }}>
              {returnError} If you completed the payment, do not pay again. Check once more in a moment.
            </p>
            <button className="btn btn-primary" onClick={settleReturn}>
              Check again
            </button>
          </>
        ) : (
          <p>Checking your payment…</p>
        )}
      </div>
    );
  if (cartItems.length === 0) {
    if (selectedOrderDetails) return null;
    return (
      <div className="container checkout-container animate-fade-in">
        <div className="step-box glass-panel text-center">
          <h3>Your bag is empty</h3>
          <p className="text-muted mt-2">Redirecting you to our bridal gown collection...</p>
          <button className="btn btn-primary mt-4" onClick={() => navigate('/dresses', { replace: true })}>
            <ArrowLeft size={16} /> Explore Gowns
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container checkout-container animate-fade-in">
      <PageBackBar
        fallbackPath="/dresses"
        trail={[
          { label: 'Home', to: '/' },
          { label: 'Wedding Dresses', to: '/dresses' },
          { label: 'Checkout' },
        ]}
      />
      {/* Top Breadcrumb Header */}
      <div className="checkout-top-bar">
        <Link to="/dresses" className="btn btn-outline btn-sm" style={{ textDecoration: 'none' }}>
          <ArrowLeft size={16} /> Back to Gowns
        </Link>
        <div className="checkout-logo">
          <span>▲ VELORA CHECKOUT</span>
        </div>
        <div className="security-tag text-muted">
          <Lock size={14} className="text-success" /> Secure checkout
        </div>
      </div>

      {/* Checkout Step Stepper Bar */}
      <div className="stepper-bar glass-panel">
        <div className={`step-item ${step >= 1 ? 'active' : ''} ${step > 1 ? 'completed' : ''}`}>
          <div className="step-num">{step > 1 ? <Check size={14} /> : 1}</div>
          <span>1. Shipping Address</span>
        </div>
        <div className="step-connector" />
        <div className={`step-item ${step >= 2 ? 'active' : ''} ${step > 2 ? 'completed' : ''}`}>
          <div className="step-num">{step > 2 ? <Check size={14} /> : 2}</div>
          <span>2. Delivery Method</span>
        </div>
        <div className="step-connector" />
        <div className={`step-item ${step >= 3 ? 'active' : ''} ${step > 3 ? 'completed' : ''}`}>
          <div className="step-num">{step > 3 ? <Check size={14} /> : 3}</div>
          <span>3. Payment</span>
        </div>
        <div className="step-connector" />
        <div className={`step-item ${step >= 4 ? 'active' : ''}`}>
          <div className="step-num">4</div>
          <span>4. Review Order</span>
        </div>
      </div>

      {/* Main Checkout Content Grid */}
      <div className="checkout-grid">
        {/* Left Interactive Form Column */}
        <div className="checkout-form-col">
          {/* STEP 1: SHIPPING ADDRESS */}
          {step === 1 && (
            <div className="step-box glass-panel animate-fade-in">
              <div className="step-box-header">
                <MapPin size={20} className="text-accent" />
                <h3>1. Select or Enter Shipping Address</h3>
              </div>

              {/* Saved Address Book Selector */}
              {user?.addresses && user.addresses.length > 0 && (
                <div className="address-book-picker">
                  <label className="picker-label">Saved Address Book:</label>
                  <div className="address-cards-grid">
                    {(user?.addresses || []).map((addr) => (
                      <div
                        key={addr.id}
                        className={`addr-picker-card ${selectedAddrId === addr.id ? 'selected' : ''}`}
                        onClick={() => handleSelectAddress(addr)}
                      >
                        <div className="addr-card-header">
                          <strong>{addr.title}</strong>
                          {addr.isDefault && <span className="default-tag">Default</span>}
                        </div>
                        <p>
                          {addr.firstName} {addr.lastName}
                        </p>
                        <p className="text-muted">
                          {addr.street}, {addr.city}, {addr.state} {addr.zip}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <hr className="divider" />

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setStep(2);
                }}
                className="address-form-grid"
              >
                <div className="form-group full-width">
                  <label htmlFor="checkoutContactEmailAddress">Contact Email Address</label>
                  <input
                    id="checkoutContactEmailAddress"
                    type="email"
                    required
                    value={displayEmail}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="checkoutFirstName">First Name</label>
                  <input
                    id="checkoutFirstName"
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="checkoutLastName">Last Name</label>
                  <input
                    id="checkoutLastName"
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                  />
                </div>

                <div className="form-group full-width">
                  <label htmlFor="checkoutStreetAddress">Street Address</label>
                  <input
                    id="checkoutStreetAddress"
                    type="text"
                    required
                    value={formData.street}
                    onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="checkoutCity">City</label>
                  <input
                    id="checkoutCity"
                    type="text"
                    required
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="checkoutStateProvince">State / Province</label>
                  <input
                    id="checkoutStateProvince"
                    type="text"
                    required
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="checkoutZipPostalCode">Zip / Postal Code</label>
                  <input
                    id="checkoutZipPostalCode"
                    type="text"
                    required
                    value={formData.zip}
                    onChange={(e) => setFormData({ ...formData, zip: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="checkoutCountry">Country</label>
                  <select
                    id="checkoutCountry"
                    value={formData.country}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  >
                    {!['United States','Bangladesh','Canada','United Kingdom','Germany','Japan'].includes(formData.country)&&<option value={formData.country}>{formData.country}</option>}<option value="United States">United States</option>
                    <option value="Bangladesh">Bangladesh</option>
                    <option value="Canada">Canada</option>
                    <option value="United Kingdom">United Kingdom</option>
                    <option value="Germany">Germany</option>
                    <option value="Japan">Japan</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="contactPhone">Delivery phone</label>
                  <input
                    id="contactPhone"
                    type="tel"
                    required
                    maxLength={40}
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
                {user.id && (
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={formData.saveAddress}
                      onChange={(e) => setFormData({ ...formData, saveAddress: e.target.checked })}
                    />{' '}
                    Save this address
                  </label>
                )}

                <div className="form-actions-bar">
                  <button type="submit" className="btn btn-accent btn-lg flex-1">
                    Continue to Delivery Method <ChevronRight size={18} />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 2: SHIPPING METHOD */}
          {step === 2 && (
            <div className="step-box glass-panel animate-fade-in">
              <div className="step-box-header">
                <Truck size={20} className="text-accent" />
                <h3>2. Select Delivery Option</h3>
              </div>

              <div className="shipping-options-list">
                {[
                  {
                    id: 'std',
                    name: 'Standard Express Shipping',
                    time: '2 - 4 Business Days',
                    cost: 5.0,
                    badge: 'POPULAR',
                  },
                  {
                    id: 'prio',
                    name: 'Priority Overnight Air Shipping',
                    time: '1 Business Day Guaranteed',
                    cost: 15.0,
                    badge: 'FASTEST',
                  },
                  {
                    id: 'eco',
                    name: 'Eco Carbon-Neutral Delivery',
                    time: '5 - 7 Business Days',
                    cost: 0.0,
                    badge: 'ECO FRIENDLY',
                  },
                ].map((option) => (
                  <div
                    key={option.id}
                    className={`shipping-option-card ${shippingMethod.id === option.id ? 'selected' : ''}`}
                    onClick={() => setShippingMethod(option)}
                  >
                    <input
                      type="radio"
                      name="shippingOption"
                      checked={shippingMethod.id === option.id}
                      onChange={() => setShippingMethod(option)}
                    />
                    <div className="option-info">
                      <div className="option-header-row">
                        <strong>{option.name}</strong>
                        <span className="badge badge-primary">{option.badge}</span>
                      </div>
                      <span className="option-time text-muted">{option.time}</span>
                    </div>
                    <div className="option-cost">
                      {option.cost === 0 || (option.id === 'std' && subtotal >= 100)
                        ? 'FREE'
                        : formatPrice(option.cost)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="form-actions-bar mt-6">
                <button className="btn btn-outline" onClick={() => setStep(1)}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button className="btn btn-accent btn-lg flex-1" onClick={() => setStep(3)}>
                  Continue to Payment <ChevronRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PAYMENT INTEGRATION */}
          {step === 3 && (
            <div className="step-box glass-panel animate-fade-in">
              <div className="step-box-header">
                <CreditCard size={20} className="text-accent" />
                <h3>3. Choose how to pay</h3>
              </div>

              <div className="shipping-options-list">
                {[
                  {
                    id: 'card',
                    name: 'Card',
                    badge: 'DEMO',
                    detail:
                      cardReady === false
                        ? 'Card payment is not available right now.'
                        : 'You will continue to Stripe. This is a demo, so no money is charged. Use card 4242 4242 4242 4242 with any future date and CVC.',
                  },
                  {
                    id: 'boutique',
                    name: 'Pay at boutique',
                    detail:
                      'Reserve now and pay at the New York boutique. We dispatch your order once payment is recorded.',
                  },
                ].map((option) => (
                  <label
                    key={option.id}
                    className={`shipping-option-card ${payment === option.id ? 'selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="paymentOption"
                      disabled={option.id === 'card' && !cardReady}
                      checked={payment === option.id}
                      onChange={() => setPayment(option.id)}
                    />
                    <div className="option-info">
                      <div className="option-header-row">
                        <strong>{option.name}</strong>
                        {option.badge && <span className="badge badge-primary">{option.badge}</span>}
                      </div>
                      <span className="option-time text-muted">{option.detail}</span>
                    </div>
                  </label>
                ))}
              </div>

              <div className="form-actions-bar mt-6">
                <button type="button" className="btn btn-outline" onClick={() => setStep(2)}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  type="button"
                  className="btn btn-accent btn-lg flex-1"
                  onClick={handleProceedToReview}
                >
                  Review Order Details <ChevronRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: REVIEW & PLACE ORDER */}
          {step === 4 && (
            <div className="step-box glass-panel animate-fade-in">
              <div className="step-box-header">
                <CheckCircle2 size={20} className="text-success" />
                <h3>4. Final Review & Place Order</h3>
              </div>

              <div className="review-summary-blocks">
                <div className="review-block">
                  <span className="block-title">Shipping Address:</span>
                  <p>
                    {formData.firstName} {formData.lastName}
                  </p>
                  <p>
                    {formData.street}, {formData.city}, {formData.state} {formData.zip}
                  </p>
                  <button onClick={() => setStep(1)} className="btn-link">
                    Edit Address
                  </button>
                </div>

                <div className="review-block">
                  <span className="block-title">Delivery Method:</span>
                  <p>
                    {shippingMethod.name} ({shippingMethod.time})
                  </p>
                  <button onClick={() => setStep(2)} className="btn-link">
                    Edit Delivery
                  </button>
                </div>

                <div className="review-block">
                  <span className="block-title">Payment Method:</span>
                  <p>
                    {payment === 'card' ? 'Card (demo, no money is charged)' : 'Pay at boutique'} · USD {total.toFixed(2)}
                  </p>
                  <button onClick={() => setStep(3)} className="btn-link">
                    Review payment
                  </button>
                </div>
              </div>

              <button
                className="btn btn-accent btn-lg w-full mt-6 place-order-btn"
                onClick={handleCompleteOrder}
                disabled={isSubmitting || !isSupabaseConfigured}
              >
                {isSubmitting ? (
                  <span>Processing Order...</span>
                ) : (
                  <>
                    <Lock size={18} />{' '}
                    {!isSupabaseConfigured
                      ? 'Checkout unavailable'
                      : (payment === 'card' ? 'Continue to card payment · USD ' : 'Place order · USD ') + total.toFixed(2)}
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Right Order Summary Sidebar */}
        <div className="checkout-summary-col">
          <div className="order-summary-card glass-panel sticky-summary">
            <h3>Order Summary</h3>

            <div className="summary-items-list">
              {cartItems.map((item) => (
                <div key={item.id} className="summary-item-row">
                  <img src={item.product.images?.[0] || item.product.image || ''} alt={item.product.name} />
                  <div className="item-meta">
                    <span className="item-title">{item.product.name}</span>
                    <span className="item-sub">
                      {item.variant.name} × {item.quantity}
                    </span>
                  </div>
                  <span className="item-price">{formatPrice(item.variant.price * item.quantity)}</span>
                </div>
              ))}
            </div>

            <hr className="divider" />

            <div className="summary-calculations">
              <div className="calc-row">
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>

              {discount > 0 && (
                <div className="calc-row text-success">
                  <span>Discount ({appliedVoucher?.code})</span>
                  <span>-{formatPrice(discount)}</span>
                </div>
              )}

              <div className="calc-row">
                <span>Shipping ({shippingMethod.name})</span>
                <span>{shippingCost === 0 ? 'FREE' : formatPrice(shippingCost)}</span>
              </div>

              <div className="calc-row">
                <span>Estimated Tax (8%)</span>
                <span>{formatPrice(tax)}</span>
              </div>

              {giftCredit > 0 && (
                <div className="calc-row text-success">
                  <span>Gift card ({appliedGiftCard})</span>
                  <span>-{formatPrice(giftCredit)}</span>
                </div>
              )}

              <div className="calc-row total-calc">
                <span>Total Due</span>
                <span className="total-val">{formatPrice(total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
