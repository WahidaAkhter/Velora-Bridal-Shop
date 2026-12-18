import { rpc, feedback } from '../../services/boutique';
import React, { useState } from 'react';
import { X, Calendar, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/useApp';
import confetti from 'canvas-confetti';

export const AppointmentModal = ({ onClose }) => {
  const { user, showToast, addAppointment, setCurrentView, setAccountTab } = useApp();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    weddingDate: '',
    appointmentDate: '',
    timeSlot: '',
    service: 'Signature Bridal Gown Consultation',
    notes: '',
  });
  React.useEffect(() => {
    const previous = document.activeElement;
    document.querySelector('.appointment-modal-box input')?.focus();
    return () => previous?.focus();
  }, []);
  const [submitted, setSubmitted] = useState(false);

  const [slots, setSlots] = useState([]);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [retry, setRetry] = useState(0);
  const refreshSlots = (changes = {}) => {
    setSlots([]);
    setIssue('');
    setFormData(f => ({ ...f, ...changes, timeSlot: '' }));
    setRetry(n => n + 1);
  };
  React.useEffect(() => {
    let active = true;
    if (formData.appointmentDate)
      rpc('fitting_slots', { day: formData.appointmentDate, experience: formData.service })
        .then((times) => {
          if (active) {
            setSlots(times);
            setIssue(times.length ? '' : 'No openings. Please choose another date.');
          }
        })
        .catch(() => {
          if (active) setIssue('Could not load available times. Please retry.');
        });
    return () => {
      active = false;
    };
  }, [formData.appointmentDate, formData.service, retry]);
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      setSubmitted(await addAppointment(formData));
    } catch (e) {
      showToast(feedback(e), 'error');
      refreshSlots();
      return;
    } finally {
      setBusy(false);
    }
    try {
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });
    } catch {
      // Confetti fallback
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="appointment-modal-box" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-icon" onClick={onClose} aria-label="Close modal">
          <X size={18} />
        </button>

        {!submitted ? (
          <>
            <div className="appointment-header">
              <span className="appointment-eyebrow">VELORA BRIDAL ATELIER</span>
              <h2 className="appointment-title">Reserve Your Bridal Appointment</h2>
              <p className="appointment-subtitle">
                Enjoy a private one-on-one consultation with our master bridal stylists in our New York salon.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="appointment-form">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="fittingFullName">Full Name *</label>
                  <input
                    id="fittingFullName"
                    type="text"
                    required
                    placeholder="e.g. Jessica Sterling"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="fittingEmailAddress">Email Address *</label>
                  <input
                    id="fittingEmailAddress"
                    type="email"
                    required
                    placeholder="jessica@example.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="fittingPhoneNumber">Phone Number *</label>
                  <input
                    id="fittingPhoneNumber"
                    type="tel"
                    required
                    placeholder="(123) 456-7890"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="fittingWeddingDate">Wedding Date</label>
                  <input
                    id="fittingWeddingDate"
                    type="date"
                    value={formData.weddingDate}
                    onChange={(e) => setFormData({ ...formData, weddingDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="fittingPreferredDate">Preferred Date *</label>
                  <input
                    id="fittingPreferredDate"
                    type="date"
                    required
                    value={formData.appointmentDate}
                    onChange={(e) => refreshSlots({ appointmentDate: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="fittingTimeSlot">Time Slot</label>
                  <select
                    id="fittingTimeSlot"
                    required
                    value={formData.timeSlot}
                    onChange={(e) => setFormData({ ...formData, timeSlot: e.target.value })}
                  >
                    <option value="">Choose a time in New York</option>
                    {slots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot} ET
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="fittingExperienceType">Experience Type</label>
                <select
                  id="fittingExperienceType"
                  value={formData.service}
                  onChange={(e) => refreshSlots({ service: e.target.value })}
                >
                  <option value="Signature Bridal Gown Consultation">
                    Signature Bridal Gown Consultation (90 Mins)
                  </option>
                  <option value="VIP Champagne Suite Styling">VIP Champagne Suite Styling (120 Mins)</option>
                  <option value="Custom Alterations & Fitting">Custom Alterations & Fitting (60 Mins)</option>
                  <option value="Veil & Accessories Styling">Veil & Accessories Styling (45 Mins)</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="fittingNotes">Booking notes (optional)</label>
                <input id="fittingNotes" maxLength={500} value={formData.notes} onChange={e => setFormData({...formData, notes:e.target.value})} />
              </div>
              {issue && (
                <p role="alert">
                  {issue}{' '}
                  <button type="button" onClick={() => refreshSlots()}>
                    Refresh
                  </button>
                </p>
              )}
              <button
                disabled={busy || !slots.includes(formData.timeSlot)}
                type="submit"
                className="appointment-submit-btn"
              >
                <Calendar size={16} /> REQUEST RESERVATION
              </button>
            </form>
          </>
        ) : (
          <div className="appointment-success-state">
            <CheckCircle2 size={54} className="success-icon-gold" />
            <h3>Fitting request received</h3>
            <p>Reservation {submitted}</p>
            <p>
              Thank you, <strong>{formData.name}</strong>. Your request is awaiting boutique approval for{' '}
              <strong>{formData.appointmentDate || 'your selected date'}</strong> at{' '}
              <strong>{formData.timeSlot} ET</strong>.
            </p>
            <span className="location-reminder">New York salon · All times Eastern</span>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              {user.id && (
                <button
                  className="appointment-done-btn"
                  onClick={() => {
                    onClose();
                    setCurrentView('account');
                    setAccountTab('appointments');
                  }}
                  style={{ flex: 1, backgroundColor: '#1F1917', color: '#FAF8F5' }}
                >
                  VIEW IN ACCOUNT
                </button>
              )}
              <button className="appointment-done-btn" onClick={onClose} style={{ flex: 1 }}>
                CLOSE
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AppointmentModal;
