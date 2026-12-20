import React, { useEffect, useState } from 'react';
import {
  Clock,
  UserCheck,
  Play,
  CheckCircle2,
  UserPlus,
  Banknote,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function BarberDashboard() {
  const { user } = useAuth();
  const [date, setDate] = useState(todayString());
  const [appointments, setAppointments] = useState([]);
  const [queueStatus, setQueueStatus] = useState(null);
  const [services, setServices] = useState([]);
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [walkInForm, setWalkInForm] = useState({
    walkInCustomerName: '',
    serviceIds: [],
    time: '11:00',
  });
  const [errorMsg, setErrorMsg] = useState('');

  async function loadQueue() {
    const [qRes, sRes] = await Promise.all([
      api.get('/barber/queue', { params: { date } }),
      api.get('/catalog/services'),
    ]);
    setAppointments(qRes.data.appointments || []);
    setQueueStatus(qRes.data.queueStatus || null);
    const svcs = sRes.data.services || [];
    setServices(svcs);
    if (walkInForm.serviceIds.length === 0 && svcs.length > 0) {
      setWalkInForm((prev) => ({ ...prev, serviceIds: [svcs[0]._id] }));
    }
  }

  useEffect(() => {
    loadQueue().catch(() => {});
  }, [date]);

  async function updateStatus(id, status) {
    setErrorMsg('');
    try {
      await api.patch(`/barber/appointments/${id}/status`, { status });
      await loadQueue();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not update status');
    }
  }

  async function confirmCash(id) {
    setErrorMsg('');
    try {
      await api.patch(`/barber/appointments/${id}/confirm-cash`);
      await loadQueue();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not confirm cash');
    }
  }

  async function submitWalkIn(e) {
    e.preventDefault();
    setErrorMsg('');
    try {
      const [y, m, d] = date.split('-').map(Number);
      const [hh, mm] = walkInForm.time.split(':').map(Number);
      const startAt = new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();

      await api.post('/barber/walk-in', {
        walkInCustomerName: walkInForm.walkInCustomerName,
        serviceIds: walkInForm.serviceIds,
        startAt,
      });
      setShowWalkIn(false);
      setWalkInForm((prev) => ({ ...prev, walkInCustomerName: '' }));
      await loadQueue();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Walk-in slot conflict');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-obsidian text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] text-brass font-semibold">
            Barber Workspace
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
            {user?.name} — Live Queue
          </h1>
          <p className="text-sm text-gray-300 mt-1">
            Track arrivals, actual service timestamps, walk-ins, and cash receipts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-steel border border-white/10 rounded-lg px-3 py-2">
            <Calendar className="w-4 h-4 text-brass" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-xs font-mono text-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowWalkIn(true)}
            className="px-4 py-2 rounded-lg bg-brass hover:bg-brass-hover text-obsidian font-semibold text-xs flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            Insert Walk-In
          </button>
        </div>
      </div>

      {queueStatus && (
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-surface rounded-xl border border-gray-200 p-4">
            <span className="text-xs text-muted">Checked-In Waiting</span>
            <p className="font-mono text-2xl font-bold text-obsidian mt-1">
              {queueStatus.waitingCount}
            </p>
          </div>
          <div className="bg-surface rounded-xl border border-gray-200 p-4">
            <span className="text-xs text-muted">Upcoming Confirmed</span>
            <p className="font-mono text-2xl font-bold text-obsidian mt-1">
              {queueStatus.upcomingCount}
            </p>
          </div>
          <div className="bg-surface rounded-xl border border-gray-200 p-4">
            <span className="text-xs text-muted">Estimated Delay</span>
            <p
              className={`font-mono text-2xl font-bold mt-1 ${
                queueStatus.estimatedDelayMinutes > 0 ? 'text-amber' : 'text-emerald'
              }`}
            >
              {queueStatus.estimatedDelayMinutes} min
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-oxblood text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="space-y-3">
        {appointments.length === 0 ? (
          <div className="bg-surface rounded-xl border border-gray-200 p-8 text-center text-sm text-muted">
            No assigned appointments for {date}.
          </div>
        ) : (
          appointments.map((appt) => {
            const clientName = appt.isWalkIn
              ? `${appt.walkInCustomerName} (Walk-In)`
              : appt.customerId?.name || 'Customer';

            return (
              <div
                key={appt._id}
                className="bg-surface rounded-xl border border-gray-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-obsidian text-brass">
                      {appt.bookingRef}
                    </span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-canvas border border-gray-200">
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
                    <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-navy/10 text-navy font-semibold">
                      {appt.status.replace('_', ' ')}
                    </span>
                    {appt.payment && (
                      <span
                        className={`text-xs font-mono uppercase px-2 py-0.5 rounded font-semibold ${
                          appt.payment.status === 'paid'
                            ? 'bg-emerald/15 text-emerald'
                            : 'bg-amber/15 text-amber'
                        }`}
                      >
                        {appt.payment.method}: {appt.payment.status.replace('_', ' ')}
                      </span>
                    )}
                  </div>

                  <p className="font-display text-lg font-bold text-obsidian">{clientName}</p>
                  <p className="text-xs text-muted">
                    {appt.selectedServices.map((s) => s.name).join(' + ')} ({appt.allocatedMinutes}{' '}
                    min total)
                  </p>

                  {(appt.actualStartedAt || appt.actualCompletedAt) && (
                    <p className="text-[11px] font-mono text-muted">
                      {appt.actualStartedAt &&
                        `Started: ${new Date(appt.actualStartedAt).toLocaleTimeString()}`}
                      {appt.actualCompletedAt &&
                        ` | Finished: ${new Date(appt.actualCompletedAt).toLocaleTimeString()}`}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  {appt.status === 'confirmed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateStatus(appt._id, 'checked_in')}
                        className="px-3 py-1.5 rounded-lg bg-navy text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Check In
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(appt._id, 'no_show')}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-oxblood text-xs font-semibold"
                      >
                        No-Show
                      </button>
                    </>
                  )}
                  {appt.status === 'checked_in' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(appt._id, 'in_progress')}
                      className="px-3 py-1.5 rounded-lg bg-brass text-obsidian text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Start Service
                    </button>
                  )}
                  {appt.status === 'in_progress' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(appt._id, 'completed')}
                      className="px-3 py-1.5 rounded-lg bg-emerald text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Complete Service
                    </button>
                  )}
                  {appt.payment?.method === 'cash' && appt.payment?.status === 'cash_due' && (
                    <button
                      type="button"
                      onClick={() => confirmCash(appt._id)}
                      className="px-3 py-1.5 rounded-lg border border-emerald text-emerald hover:bg-emerald/10 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Banknote className="w-3.5 h-3.5" />
                      Confirm Cash (${appt.totalPriceSnapshot})
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {showWalkIn && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={submitWalkIn}
            className="bg-surface rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-xl font-bold">Insert Walk-In Client</h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Client Name</label>
              <input
                type="text"
                required
                value={walkInForm.walkInCustomerName}
                onChange={(e) =>
                  setWalkInForm({ ...walkInForm, walkInCustomerName: e.target.value })
                }
                placeholder="Walk-in guest name"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Start Time ({date})</label>
              <input
                type="time"
                required
                value={walkInForm.time}
                onChange={(e) => setWalkInForm({ ...walkInForm, time: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Service</label>
              <select
                value={walkInForm.serviceIds[0] || ''}
                onChange={(e) => setWalkInForm({ ...walkInForm, serviceIds: [e.target.value] })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              >
                {services
                  .filter((s) => !s.isAddon)
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.baselineDurationMinutes}m + {s.cleanupBufferMinutes}m)
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowWalkIn(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brass text-obsidian text-xs font-semibold"
              >
                Add Walk-In
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
