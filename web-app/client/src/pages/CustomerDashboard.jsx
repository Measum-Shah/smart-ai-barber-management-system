import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  XCircle,
  CreditCard,
  SlidersHorizontal,
  Receipt,
  Sparkles,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import AIStyleStudio from '../components/AIStyleStudio';

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getVisitDisplayStatus(appt) {
  if (appt.status === 'cancelled') {
    return { label: 'Cancelled', cls: 'bg-red-100 text-oxblood' };
  }
  if (appt.status === 'no_show') {
    return { label: 'No Show', cls: 'bg-red-100 text-oxblood' };
  }
  const now = new Date();
  const end = new Date(appt.plannedEndAt);
  if (appt.status === 'completed' || end <= now) {
    return { label: 'Visit Completed', cls: 'bg-obsidian text-brass' };
  }
  if (appt.status === 'in_progress') {
    return { label: 'In Progress', cls: 'bg-amber/15 text-amber' };
  }
  if (appt.status === 'checked_in') {
    return { label: 'Checked In', cls: 'bg-navy/15 text-navy' };
  }
  return { label: 'Pending Visit', cls: 'bg-emerald/15 text-emerald' };
}

function StatusBadge({ appt }) {
  const badge = getVisitDisplayStatus(appt);
  return (
    <span
      className={`px-2.5 py-1 rounded-md text-[11px] font-mono uppercase font-semibold ${badge.cls}`}
    >
      {badge.label}
    </span>
  );
}

export default function CustomerDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('visits');
  const [services, setServices] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [savedRecommendations, setSavedRecommendations] = useState([]);
  const [bookingMsg, setBookingMsg] = useState({ type: '', text: '' });

  // Revise Style Modal (FR-22)
  const [reviseTarget, setReviseTarget] = useState(null);
  const [reviseIds, setReviseIds] = useState([]);
  const [reviseConflict, setReviseConflict] = useState(null);

  // Reschedule Modal (FR-23)
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayString());
  const [rescheduleSlots, setRescheduleSlots] = useState([]);

  // Receipt Modal (FR-34) & Stripe verification (FR-32)
  const [receiptData, setReceiptData] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  async function loadInitial() {
    const [svcRes, myRes, aiRes] = await Promise.all([
      api.get('/catalog/services'),
      api.get('/bookings/my'),
      api.get('/ai/my-photos').catch(() => ({ data: { photos: [] } })),
    ]);
    setServices(svcRes.data.services || []);
    setAppointments(myRes.data.appointments || []);
    setSavedRecommendations(aiRes.data.photos || []);
  }

  useEffect(() => {
    loadInitial().catch(() => {});

    const paymentStatus = searchParams.get('payment');
    const sessionId = searchParams.get('session_id');
    if (paymentStatus === 'success' && sessionId) {
      setTab('visits');
      api
        .post('/payments/verify-session', { sessionId })
        .then((res) => {
          if (res.data.verified) {
            setBookingMsg({ type: 'success', text: 'Online payment verified and marked Paid.' });
            loadInitial();
          } else {
            setBookingMsg({ type: 'error', text: res.data.message || 'Payment not yet settled.' });
          }
        })
        .catch((err) => {
          setBookingMsg({
            type: 'error',
            text: err.response?.data?.error || 'Could not verify Stripe session.',
          });
        })
        .finally(() => setSearchParams({}));
    } else if (paymentStatus === 'cancelled') {
      setTab('visits');
      setBookingMsg({
        type: 'error',
        text: 'Online checkout was cancelled. You can retry online payment or pay Cash at Shop.',
      });
      setSearchParams({});
    }
  }, []);

  async function handleCancel(id) {
    try {
      await api.patch(`/bookings/${id}/cancel`);
      await loadInitial();
    } catch (err) {
      alert(err.response?.data?.error || 'Cancellation failed');
    }
  }

  async function submitReviseStyle(confirmNewStartAt = null) {
    if (!reviseTarget || reviseIds.length === 0) return;
    try {
      const res = await api.patch(`/bookings/${reviseTarget._id}/revise-style`, {
        serviceIds: reviseIds,
        confirmNewStartAt,
      });
      if (res.data.needsNewSlot) {
        setReviseConflict(res.data);
      } else {
        setReviseTarget(null);
        setReviseConflict(null);
        await loadInitial();
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Could not revise style');
    }
  }

  async function loadRescheduleSlots(appt, newDate) {
    setRescheduleDate(newDate);
    const ids = appt.selectedServices.map((s) => s.serviceId).join(',');
    const res = await api.get('/bookings/availability', {
      params: { barberId: appt.barberId?._id || appt.barberId, date: newDate, serviceIds: ids },
    });
    setRescheduleSlots(res.data.slots || []);
  }

  async function confirmReschedule(startAt) {
    try {
      await api.patch(`/bookings/${rescheduleTarget._id}/reschedule`, { startAt });
      setRescheduleTarget(null);
      await loadInitial();
    } catch (err) {
      alert(err.response?.data?.error || 'Reschedule failed');
    }
  }

  async function startStripeCheckout(appointmentId) {
    setBookingMsg({ type: '', text: '' });
    try {
      const res = await api.post('/payments/create-checkout', { appointmentId });
      if (res.data.checkoutUrl) {
        window.location.href = res.data.checkoutUrl;
      }
    } catch (err) {
      setBookingMsg({
        type: 'error',
        text: err.response?.data?.error || 'Could not start Stripe checkout.',
      });
    }
  }

  async function openReceipt(appointmentId) {
    try {
      const res = await api.get(`/payments/receipt/${appointmentId}`);
      setReceiptData(res.data.receipt);
    } catch (err) {
      alert(err.response?.data?.error || 'Could not load receipt');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-obsidian text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] text-brass font-semibold">
            Customer Portal
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
            Welcome, {user?.name}
          </h1>
          <p className="text-sm text-gray-300 mt-1">
            Use the AI Style Studio, browse Services &amp; Cart, and manage your visits.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/ai-studio"
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-slate-steel text-gray-200 hover:bg-white/10 transition-colors"
          >
            AI Style Studio
          </Link>
          <Link
            to="/services"
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-brass text-obsidian hover:bg-brass-hover transition-colors"
          >
            Services &amp; Booking
          </Link>
        </div>
      </div>

      {bookingMsg.text && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center gap-2 ${
            bookingMsg.type === 'success'
              ? 'bg-emerald/10 border-emerald/30 text-emerald'
              : 'bg-red-50 border-red-200 text-oxblood'
          }`}
        >
          {bookingMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{bookingMsg.text}</span>
        </div>
      )}

      {tab === 'visits' && (
        <div className="space-y-4">
          {appointments.length === 0 ? (
            <div className="bg-surface rounded-xl border border-gray-200 p-8 text-center text-sm text-muted space-y-3">
              <p>You have no appointments yet.</p>
              <Link
                to="/services"
                className="inline-block px-4 py-2 rounded-lg bg-obsidian text-brass text-xs font-semibold"
              >
                Browse Services &amp; Book
              </Link>
            </div>
          ) : (
            appointments.map((appt) => (
              <div
                key={appt._id}
                className="bg-surface rounded-xl border border-gray-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-obsidian text-brass">
                      {appt.bookingRef}
                    </span>
                    <StatusBadge appt={appt} />
                    {appt.payment && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono uppercase bg-canvas border border-gray-200 text-ink">
                        {appt.payment.method} : {appt.payment.status.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <p className="font-display text-lg font-bold text-obsidian">
                    {appt.selectedServices.map((s) => s.name).join(' + ')}
                  </p>
                  <p className="text-xs text-muted font-mono flex flex-wrap items-center gap-3">
                    <span>Barber: {appt.barberId?.name || 'Assigned Barber'}</span>
                    <span>
                      Visit: {new Date(appt.startAt).toLocaleDateString()}{' '}
                      {new Date(appt.startAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      -{' '}
                      {new Date(appt.plannedEndAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="font-semibold text-obsidian">
                      Bill: ${appt.totalPriceSnapshot.toFixed(2)}
                    </span>
                  </p>
                  {appt.aiStyleContext?.faceShape && (
                    <p className="text-[11px] font-mono text-navy">
                      Saved AI Style: {appt.aiStyleContext.faceShape} shape (
                      {appt.aiStyleContext.selectedTemplateKey})
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openReceipt(appt._id)}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 hover:border-brass text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Receipt
                  </button>
                  {appt.status !== 'cancelled' &&
                    appt.payment &&
                    appt.payment.status !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => startStripeCheckout(appt._id)}
                        className="px-3 py-1.5 rounded-lg bg-obsidian text-brass hover:bg-slate-steel text-xs font-semibold flex items-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Pay Online (Test Mode)
                      </button>
                    )}
                  {appt.status === 'confirmed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReviseTarget(appt);
                          setReviseIds(appt.selectedServices.map((s) => s.serviceId));
                          setReviseConflict(null);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-gray-300 hover:border-brass text-xs font-semibold flex items-center gap-1.5"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Revise Style
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(appt);
                          loadRescheduleSlots(appt, todayString());
                        }}
                        className="px-3 py-1.5 rounded-lg border border-gray-300 hover:border-brass text-xs font-semibold flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(appt._id)}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-oxblood hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}

          {/* Saved AI Recommendations History */}
          {savedRecommendations.length > 0 && (
            <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4 mt-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-obsidian flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-brass" />
                  Saved AI Style Recommendations ({savedRecommendations.length})
                </h2>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {savedRecommendations.map((rec) => (
                  <div
                    key={rec._id}
                    className="p-4 rounded-xl bg-canvas border border-gray-200 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold uppercase text-obsidian">
                        Shape: {rec.analysisResult?.faceShape || 'unknown'}
                      </span>
                      <span className="text-muted">
                        {new Date(rec.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(rec.analysisResult?.recommendations || []).slice(0, 4).map((r, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded bg-obsidian text-brass font-mono text-[11px]"
                        >
                          {r.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Revise Style Modal (FR-22) */}
      {reviseTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-xl font-bold">
              Revise Style — {reviseTarget.bookingRef}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {services.map((svc) => {
                const active = reviseIds.includes(svc._id);
                return (
                  <button
                    type="button"
                    key={svc._id}
                    onClick={() =>
                      setReviseIds((prev) =>
                        prev.includes(svc._id)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== svc._id)
                            : prev
                          : [...prev, svc._id]
                      )
                    }
                    className={`p-2.5 rounded-lg border text-left text-xs ${
                      active ? 'border-brass bg-brass/10 font-semibold' : 'border-gray-200'
                    }`}
                  >
                    <div>{svc.name}</div>
                    <div className="font-mono text-muted">
                      ${svc.price} | {svc.baselineDurationMinutes}m
                    </div>
                  </button>
                );
              })}
            </div>

            {reviseConflict && (
              <div className="p-3.5 rounded-xl bg-amber/10 border border-amber/30 space-y-2.5">
                <p className="text-xs font-semibold text-amber">
                  Time Extension Conflict: {reviseConflict.reason}. Select an alternative slot:
                </p>
                <div className="grid grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                  {reviseConflict.alternativeSlots.map((slot) => (
                    <button
                      type="button"
                      key={slot.startAt}
                      onClick={() => submitReviseStyle(slot.startAt)}
                      className="px-2 py-1.5 rounded bg-obsidian text-brass font-mono text-xs"
                    >
                      {slot.startLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setReviseTarget(null);
                  setReviseConflict(null);
                }}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
              >
                Close
              </button>
              {!reviseConflict && (
                <button
                  type="button"
                  onClick={() => submitReviseStyle(null)}
                  className="px-4 py-2 rounded-lg bg-brass text-obsidian text-xs font-semibold"
                >
                  Save Style Update
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Modal (FR-23) */}
      {rescheduleTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-xl font-bold">
              Reschedule — {rescheduleTarget.bookingRef}
            </h3>
            <input
              type="date"
              min={todayString()}
              value={rescheduleDate}
              onChange={(e) => loadRescheduleSlots(rescheduleTarget, e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
            />
            <div className="grid grid-cols-3 gap-2 max-h-52 overflow-y-auto">
              {rescheduleSlots.length === 0 ? (
                <p className="col-span-3 text-xs text-muted">No slots available on this date.</p>
              ) : (
                rescheduleSlots.map((slot) => (
                  <button
                    type="button"
                    key={slot.startAt}
                    onClick={() => confirmReschedule(slot.startAt)}
                    className="px-2 py-2 rounded-lg bg-canvas border border-gray-200 hover:border-brass font-mono text-xs"
                  >
                    {slot.startLabel}
                  </button>
                ))
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {receiptData && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <div>
                <span className="text-[11px] uppercase tracking-wider font-semibold text-brass-hover">
                  Official Booking Receipt
                </span>
                <h3 className="font-display text-xl font-bold">{receiptData.bookingRef}</h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-navy/10 text-navy font-mono text-[11px] uppercase font-semibold">
                {receiptData.payment?.mode || 'sandbox'} mode
              </span>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Customer</span>
                <span className="font-semibold">{receiptData.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Barber</span>
                <span className="font-semibold">{receiptData.barberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Scheduled Time</span>
                <span className="font-mono">{new Date(receiptData.startAt).toLocaleString()}</span>
              </div>
            </div>

            <div className="border-t border-b border-gray-200 py-3 space-y-1.5 text-xs">
              {receiptData.services.map((s) => (
                <div key={s.serviceId} className="flex justify-between">
                  <span>{s.name}</span>
                  <span className="font-mono">${s.priceSnapshot.toFixed(2)}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold text-sm pt-2 border-t border-gray-100">
                <span>Total</span>
                <span className="font-mono">${receiptData.totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-muted">Payment Method</span>
                <span className="uppercase">{receiptData.payment?.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Payment Status</span>
                <span className="uppercase font-bold">
                  {receiptData.payment?.status?.replace('_', ' ')}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setReceiptData(null)}
                className="px-4 py-2 rounded-lg bg-obsidian text-brass text-xs font-semibold"
              >
                Close Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
