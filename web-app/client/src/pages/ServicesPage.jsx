import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Scissors,
  Clock,
  ShoppingBag,
  Plus,
  Check,
  Calendar,
  Banknote,
  CreditCard,
  AlertTriangle,
  CheckCircle2,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ClippersIcon,
  StraightRazorIcon,
  BeardCombIcon,
} from '../components/icons/BarberIcons';

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getCategoryIcon(category) {
  switch (category) {
    case 'fade':
      return ClippersIcon;
    case 'beard':
    case 'shave':
      return StraightRazorIcon;
    case 'addon':
      return BeardCombIcon;
    default:
      return Scissors;
  }
}

const HALF_HOUR_TIMES = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
  '18:00', '18:30', '19:00', '19:30', '20:00',
];

function combineDateTimeISO(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
}

export default function ServicesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [services, setServices] = useState([]);
  const [barbers, setBarbers] = useState([]);
  const [cart, setCart] = useState([]);

  // Top Booking Form State
  const [barberId, setBarberId] = useState(location.state?.barberId || '');
  const [date, setDate] = useState(location.state?.date || todayString());
  const [fromTime, setFromTime] = useState(location.state?.startTime || '10:00');
  const [toTime, setToTime] = useState(location.state?.endTime || '10:30');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [notes, setNotes] = useState('');
  const [gridSlots, setGridSlots] = useState([]);

  // Payment Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (user?.phone && !contactPhone) setContactPhone(user.phone);
  }, [user]);

  useEffect(() => {
    Promise.all([api.get('/catalog/services'), api.get('/catalog/barbers')])
      .then(([sRes, bRes]) => {
        const svcs = sRes.data.services || [];
        setServices(svcs);
        if (location.state?.preselectedServiceId) {
          const found = svcs.find((x) => x._id === location.state.preselectedServiceId);
          if (found) setCart([found]);
        }
        const brbs = bRes.data.barbers || [];
        setBarbers(brbs);
        if (brbs[0] && !barberId) setBarberId(brbs[0]._id);
      })
      .catch(() => {});
  }, []);

  function loadGrid() {
    if (!barberId || !date) return;
    api
      .get('/bookings/grid', { params: { barberId, date } })
      .then((res) => setGridSlots(res.data.slots || []))
      .catch(() => setGridSlots([]));
  }

  useEffect(() => {
    loadGrid();
  }, [barberId, date]);

  function requireLoginRedirect(e) {
    if (e) e.preventDefault();
    navigate('/auth', { state: { toast: 'Please log in first for the booking.' } });
  }

  function handleSelectService(svc) {
    if (!user) {
      requireLoginRedirect();
      return;
    }
    setCart((prev) =>
      prev.some((x) => x._id === svc._id)
        ? prev.filter((x) => x._id !== svc._id)
        : [...prev, svc]
    );
  }

  function handleGridSlotClick(slot) {
    if (!user) {
      requireLoginRedirect();
      return;
    }
    if (slot.isBooked || slot.isBreak) return;
    setFromTime(slot.startLabel);
    setToTime(slot.endLabel);
  }

  function handleDoubleDuration() {
    if (!user) {
      requireLoginRedirect();
      return;
    }
    const idx = HALF_HOUR_TIMES.indexOf(fromTime);
    if (idx !== -1 && idx + 2 < HALF_HOUR_TIMES.length) {
      setToTime(HALF_HOUR_TIMES[idx + 2]);
    }
  }

  function handleOpenConfirmModal(e) {
    e.preventDefault();
    if (!user) {
      requireLoginRedirect();
      return;
    }
    if (cart.length === 0) {
      setFeedback({ type: 'error', text: 'Please select at least one service below before confirming.' });
      return;
    }
    if (toTime <= fromTime) {
      setFeedback({ type: 'error', text: 'End time must be after start time.' });
      return;
    }
    setFeedback({ type: '', text: '' });
    setShowPaymentModal(true);
  }

  async function finalizeBookingWithPayment(paymentChoice) {
    setSubmitting(true);
    setFeedback({ type: '', text: '' });

    const backendMethod = paymentChoice === 'cash' ? 'cash' : 'online';
    const startAt = combineDateTimeISO(date, fromTime);
    const requestedEndAt = combineDateTimeISO(date, toTime);

    try {
      const res = await api.post('/bookings', {
        barberId,
        serviceIds: cart.map((s) => s._id),
        startAt,
        requestedEndAt,
        paymentMethod: backendMethod,
        contactPhone,
        notes,
      });
      const appt = res.data.appointment;
      setShowPaymentModal(false);
      loadGrid();

      if (paymentChoice === 'pay_now') {
        try {
          const checkout = await api.post('/payments/create-checkout', {
            appointmentId: appt._id,
          });
          if (checkout.data.checkoutUrl) {
            window.location.href = checkout.data.checkoutUrl;
            return;
          }
        } catch (payErr) {
          setFeedback({
            type: 'error',
            text: `Booking ${appt.bookingRef} confirmed (Payment Pending): ${
              payErr.response?.data?.error || 'Complete Stripe payment from My Visits.'
            }`,
          });
          setCart([]);
          return;
        }
      }

      setFeedback({
        type: 'success',
        text:
          paymentChoice === 'pay_after'
            ? `Booking ${appt.bookingRef} confirmed (${fromTime} - ${toTime}). Payment set to Pending (Pay After Service).`
            : `Booking ${appt.bookingRef} confirmed (${fromTime} - ${toTime}). Cash Due at Shop.`,
      });
      setCart([]);
      setNotes('');
    } catch (err) {
      setShowPaymentModal(false);
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Could not complete booking for the selected time range.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const cartTotal = cart.reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="bg-obsidian text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] text-brass font-semibold">
            Services &amp; Half-Hour Booking
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
            Reserve Your Time &amp; Select Services
          </h1>
          <p className="text-sm text-gray-300 mt-1">
            Pick your barber, date, and half-hour or 1-hour time range at the top, then select
            services below and confirm.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-steel border border-white/10 text-xs font-mono text-brass shrink-0">
          <ShoppingBag className="w-4 h-4" />
          Selected: {cart.length} (${cartTotal.toFixed(2)})
        </div>
      </div>

      {feedback.text && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald/10 border-emerald/30 text-emerald'
              : 'bg-red-50 border-red-200 text-oxblood'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TOP: Complete Booking Form + Half-Hour Bookings Grid */}
      <form
        onSubmit={handleOpenConfirmModal}
        className="bg-surface rounded-2xl border border-gray-200 p-6 space-y-6 shadow-sm"
      >
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              Barber
            </label>
            <select
              value={barberId}
              onMouseDown={(e) => {
                if (!user) requireLoginRedirect(e);
              }}
              onChange={(e) => {
                if (!user) return requireLoginRedirect();
                setBarberId(e.target.value);
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm bg-canvas"
            >
              {barbers.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              Date
            </label>
            <input
              type="date"
              min={todayString()}
              value={date}
              onMouseDown={(e) => {
                if (!user) requireLoginRedirect(e);
              }}
              onChange={(e) => {
                if (!user) return requireLoginRedirect();
                setDate(e.target.value);
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm font-mono bg-canvas"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              From Time
            </label>
            <select
              value={fromTime}
              onMouseDown={(e) => {
                if (!user) requireLoginRedirect(e);
              }}
              onChange={(e) => {
                if (!user) return requireLoginRedirect();
                setFromTime(e.target.value);
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm font-mono bg-canvas"
            >
              {HALF_HOUR_TIMES.slice(0, -1).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              To Time
            </label>
            <select
              value={toTime}
              onMouseDown={(e) => {
                if (!user) requireLoginRedirect(e);
              }}
              onChange={(e) => {
                if (!user) return requireLoginRedirect();
                setToTime(e.target.value);
              }}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm font-mono bg-canvas"
            >
              {HALF_HOUR_TIMES.slice(1).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              Phone Number
            </label>
            <input
              type="tel"
              required
              value={contactPhone}
              onMouseDown={(e) => {
                if (!user) requireLoginRedirect(e);
              }}
              onChange={(e) => {
                if (!user) return requireLoginRedirect();
                setContactPhone(e.target.value);
              }}
              placeholder="+92 300 1234567"
              className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm font-mono bg-canvas"
            />
          </div>
        </div>

        {/* Half-Hour Slots Grid */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Half-Hour Bookings Grid (Click a slot or double for 1 hour)
            </span>
            <button
              type="button"
              onClick={handleDoubleDuration}
              className="px-3 py-1 rounded-md bg-obsidian text-brass text-xs font-semibold"
            >
              Set 1 Hour Range ({fromTime} + 60m)
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
            {gridSlots.map((slot) => {
              const isSelected =
                !slot.isBooked &&
                !slot.isBreak &&
                slot.startLabel >= fromTime &&
                slot.endLabel <= toTime;
              return (
                <button
                  type="button"
                  key={slot.startAt}
                  disabled={slot.isBooked || slot.isBreak}
                  onClick={() => handleGridSlotClick(slot)}
                  className={`p-2 rounded-lg border text-center font-mono text-xs transition-colors ${
                    slot.isBooked || slot.isBreak
                      ? 'bg-red-600 text-white border-red-700 cursor-not-allowed'
                      : isSelected
                      ? 'bg-obsidian text-brass border-obsidian font-bold'
                      : 'bg-white text-ink border-gray-300 hover:border-brass'
                  }`}
                >
                  <div>{slot.label}</div>
                  <div className="text-[10px] uppercase">
                    {slot.isBooked ? 'Booked' : slot.isBreak ? 'Break' : isSelected ? 'Selected' : 'Open'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-gray-100">
          <div className="text-xs font-mono text-muted">
            Selected Range: <strong className="text-obsidian">{date}</strong> |{' '}
            <strong className="text-obsidian">{fromTime} - {toTime}</strong> | Services:{' '}
            <strong className="text-obsidian">{cart.length}</strong> | Total:{' '}
            <strong className="text-obsidian">${cartTotal.toFixed(2)}</strong>
          </div>
          <button
            type="submit"
            className="px-6 py-3 rounded-lg bg-brass hover:bg-brass-hover text-obsidian font-semibold text-sm shrink-0"
          >
            Confirm Booking
          </button>
        </div>
      </form>

      {/* BELOW: All Services Selection */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-obsidian">
          Select Services Below
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((svc) => {
            const Icon = getCategoryIcon(svc.category);
            const inCart = cart.some((x) => x._id === svc._id);
            return (
              <div
                key={svc._id}
                className={`bg-surface rounded-xl border p-5 flex flex-col justify-between transition-all ${
                  inCart ? 'border-brass ring-1 ring-brass' : 'border-gray-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-lg bg-obsidian text-brass flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-lg font-bold text-obsidian">
                      ${svc.price.toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-oxblood">
                      {svc.category}
                    </span>
                    <h3 className="font-display text-lg font-bold text-obsidian">{svc.name}</h3>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{svc.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-muted flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-brass" />
                    {svc.baselineDurationMinutes}m + {svc.cleanupBufferMinutes}m
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectService(svc)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      inCart
                        ? 'bg-emerald text-white'
                        : 'bg-obsidian text-brass hover:bg-slate-steel'
                    }`}
                  >
                    {inCart ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Selected
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        Select Service
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <div>
                <span className="text-[11px] uppercase tracking-wider font-semibold text-brass-hover">
                  Checkout Options
                </span>
                <h3 className="font-display text-xl font-bold text-obsidian">
                  Choose Payment Method
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="text-muted hover:text-obsidian"
                aria-label="Close payment modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-canvas border border-gray-200 space-y-1 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-muted">Slot</span>
                <span className="font-bold">{date} | {fromTime} - {toTime}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Services</span>
                <span>{cart.length} selected</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-obsidian pt-1 border-t border-gray-200">
                <span>Total Cost</span>
                <span>${cartTotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => finalizeBookingWithPayment('pay_now')}
                className="w-full py-3 px-4 rounded-xl bg-obsidian hover:bg-slate-steel text-brass font-semibold text-xs flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                Pay Now Online (Stripe Test Mode)
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => finalizeBookingWithPayment('pay_after')}
                className="w-full py-3 px-4 rounded-xl bg-navy hover:opacity-95 text-white font-semibold text-xs flex items-center justify-center gap-2"
              >
                <Calendar className="w-4 h-4" />
                Pay After Service (Online Pending)
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => finalizeBookingWithPayment('cash')}
                className="w-full py-3 px-4 rounded-xl border border-gray-300 hover:border-brass text-obsidian font-semibold text-xs flex items-center justify-center gap-2"
              >
                <Banknote className="w-4 h-4 text-emerald" />
                Cash at Shop
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
