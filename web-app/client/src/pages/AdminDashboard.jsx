import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Scissors,
  BarChart3,
  Download,
  Banknote,
  CreditCard,
  FileText,
  CheckCircle2,
  Calendar,
  Camera,
  UserPlus,
  Edit3,
  Plus,
  Trash2,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import api from '../api/client';

function toLocalYmd(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [barbers, setBarbers] = useState([]);
  const [services, setServices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  // Bookings filters
  const [bookingDateFilter, setBookingDateFilter] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');

  // AI usage user dropdown state
  const [expandedAiUserId, setExpandedAiUserId] = useState(null);

  // Cash & Online date filter (defaults to today)
  const todayYmd = toLocalYmd(new Date());
  const [paymentFilterMode, setPaymentFilterMode] = useState('single'); // 'single' | 'range' | 'all'
  const [paymentDate, setPaymentDate] = useState(todayYmd);
  const [paymentStartDate, setPaymentStartDate] = useState(todayYmd);
  const [paymentEndDate, setPaymentEndDate] = useState(todayYmd);

  // Add / Edit Barber Modal
  const [barberModal, setBarberModal] = useState(null);
  const [barberForm, setBarberForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: 'Password123!',
    title: 'Master Barber',
    bio: '',
    avatarUrl: '',
    specialties: '',
  });

  // Add Service Modal
  const [showAddService, setShowAddService] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    name: '',
    category: 'haircut',
    description: '',
    price: '25',
    baselineDurationMinutes: '30',
    cleanupBufferMinutes: '10',
    isAddon: false,
  });

  async function loadAll() {
    const [bRes, sRes, rRes, aRes] = await Promise.all([
      api.get('/admin/barbers'),
      api.get('/catalog/services?all=true'),
      api.get('/admin/reports/summary'),
      api.get('/admin/audit-logs'),
    ]);
    setBarbers(bRes.data.barbers || []);
    setServices(sRes.data.services || []);
    setSummary(rRes.data || null);
    setAuditLogs(aRes.data.logs || []);
  }

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  async function toggleBarberStatus(barber) {
    const res = await api.patch(`/admin/barbers/${barber._id}`, {
      isActive: !barber.isActive,
    });
    setBarbers((prev) => prev.map((b) => (b._id === barber._id ? res.data.barber : b)));
  }

  function openAddBarber() {
    setBarberForm({
      name: '',
      email: '',
      phone: '',
      password: 'Password123!',
      title: 'Master Barber',
      bio: '',
      avatarUrl: '',
      specialties: 'Skin Fade, Classic Cut',
    });
    setBarberModal({ mode: 'add' });
  }

  function openEditBarber(barber) {
    setBarberForm({
      name: barber.name,
      email: barber.email,
      phone: barber.phone,
      password: '',
      title: barber.barberProfile?.title || 'Master Barber',
      bio: barber.barberProfile?.bio || '',
      avatarUrl: barber.barberProfile?.avatarUrl || '',
      specialties: (barber.barberProfile?.specialties || []).join(', '),
    });
    setBarberModal({ mode: 'edit', id: barber._id });
  }

  async function saveBarber(e) {
    e.preventDefault();
    const profilePayload = {
      title: barberForm.title,
      bio: barberForm.bio,
      avatarUrl: barberForm.avatarUrl,
      specialties: barberForm.specialties
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    try {
      if (barberModal.mode === 'add') {
        await api.post('/admin/barbers', {
          name: barberForm.name,
          email: barberForm.email,
          phone: barberForm.phone,
          password: barberForm.password,
          barberProfile: profilePayload,
        });
      } else {
        await api.patch(`/admin/barbers/${barberModal.id}`, {
          name: barberForm.name,
          phone: barberForm.phone,
          barberProfile: profilePayload,
        });
      }
      setBarberModal(null);
      await loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not save barber details');
    }
  }

  async function updatePaymentStatus(paymentId, status) {
    try {
      await api.patch(`/admin/payments/${paymentId}/status`, { status });
      await loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not update payment status');
    }
  }

  async function handleDeleteUser(user) {
    if (!window.confirm(`Remove registered user "${user.name}" (${user.email})?`)) return;
    try {
      await api.delete(`/admin/users/${user._id}`);
      await loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not remove user');
    }
  }

  async function handleExportCsv() {
    const res = await api.get('/admin/reports/export-csv', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smart-barber-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCreateService(e) {
    e.preventDefault();
    try {
      const slug = serviceForm.name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      await api.post('/catalog/services', {
        name: serviceForm.name,
        slug: `${slug}-${Date.now().toString().slice(-4)}`,
        category: serviceForm.category,
        description: serviceForm.description,
        price: Number(serviceForm.price),
        baselineDurationMinutes: Number(serviceForm.baselineDurationMinutes),
        cleanupBufferMinutes: Number(serviceForm.cleanupBufferMinutes),
        isAddon: serviceForm.isAddon,
      });
      setShowAddService(false);
      setServiceForm({
        name: '',
        category: 'haircut',
        description: '',
        price: '25',
        baselineDurationMinutes: '30',
        cleanupBufferMinutes: '10',
        isAddon: false,
      });
      await loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not create service');
    }
  }

  async function handleDeleteService(id) {
    try {
      await api.delete(`/catalog/services/${id}`);
      await loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not remove service');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-obsidian text-white rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] text-brass font-semibold">
            Admin Console
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
            Shop Operations, Users, AI Logs &amp; Reconciliation
          </h1>
          <p className="text-sm text-gray-300 mt-1">
            Monitor bookings, registered users, AI recommendation history, barbers, services, and
            cash/online payments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 rounded-lg bg-brass hover:bg-brass-hover text-obsidian font-semibold text-xs flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export CSV Report
          </button>
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-steel border border-white/10 text-xs font-mono text-brass">
            <ShieldCheck className="w-4 h-4" />
            Admin Verified
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Analytics & Mix', icon: BarChart3 },
          { id: 'bookings', label: 'Bookings & Phones', icon: Calendar },
          { id: 'users', label: 'Registered Users', icon: Users },
          { id: 'ai', label: 'AI Model Usage', icon: Camera },
          { id: 'payments', label: 'Cash & Online', icon: Banknote },
          { id: 'staff', label: 'Barbers & Catalog', icon: Scissors },
          { id: 'audit', label: 'Audit Trail', icon: FileText },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 border transition-colors ${
                tab === item.id
                  ? 'bg-obsidian text-brass border-obsidian'
                  : 'bg-surface border-gray-200 text-ink hover:border-brass'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && summary && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Bookings', value: summary.kpis.totalBookings },
              { label: 'Registered Users', value: summary.kpis.totalUsers },
              { label: 'AI Model Uses', value: summary.kpis.totalAiUsages },
              { label: 'Cash Received', value: `$${summary.kpis.cashCollected.toFixed(2)}` },
              { label: 'Cash Due', value: `$${summary.kpis.cashDue.toFixed(2)}` },
              { label: 'Online Paid', value: `$${summary.kpis.onlinePaid.toFixed(2)}` },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-surface rounded-xl border border-gray-200 p-4">
                <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">
                  {kpi.label}
                </span>
                <p className="font-mono text-xl font-bold text-obsidian mt-1">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-3">
            <h2 className="font-display text-lg font-bold">Service Mix Breakdown</h2>
            {summary.serviceMix.length === 0 ? (
              <p className="text-xs text-muted">No active bookings recorded yet.</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {summary.serviceMix.map((item) => (
                  <div
                    key={item.name}
                    className="p-3 rounded-lg bg-canvas border border-gray-200 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-obsidian">{item.name}</span>
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-obsidian text-brass">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'bookings' && summary && (() => {
        const filteredBookings = (summary.bookings || []).filter((b) => {
          const bDate = toLocalYmd(b.startAt);
          if (bookingDateFilter && bDate !== bookingDateFilter) return false;
          if (bookingSearch.trim()) {
            const q = bookingSearch.trim().toLowerCase();
            const custName = (b.isWalkIn ? b.walkInCustomerName : b.customerId?.name || '').toLowerCase();
            const ref = (b.bookingRef || '').toLowerCase();
            const phone = (b.contactPhone || b.customerId?.phone || '').toLowerCase();
            if (!custName.includes(q) && !ref.includes(q) && !phone.includes(q)) return false;
          }
          return true;
        });

        return (
          <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold">
                All Bookings, Customer Data &amp; Timings ({filteredBookings.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    placeholder="Search by username..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                  />
                </div>
                <input
                  type="date"
                  value={bookingDateFilter}
                  onChange={(e) => setBookingDateFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-mono bg-white"
                />
                {(bookingDateFilter || bookingSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setBookingDateFilter('');
                      setBookingSearch('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold hover:border-brass"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-muted uppercase font-mono">
                    <th className="py-2.5 pr-3">Ref</th>
                    <th className="py-2.5 pr-3">Customer &amp; Phone</th>
                    <th className="py-2.5 pr-3">Barber</th>
                    <th className="py-2.5 pr-3">Booking Date &amp; Time</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredBookings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-muted">
                        No bookings match the selected date or username filter.
                      </td>
                    </tr>
                  ) : (
                    filteredBookings.map((b) => (
                      <tr key={b._id}>
                        <td className="py-3 pr-3 font-mono font-bold text-obsidian">{b.bookingRef}</td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-obsidian">
                            {b.isWalkIn ? `${b.walkInCustomerName} (Walk-In)` : b.customerId?.name || 'Customer'}
                          </p>
                          <p className="font-mono text-muted">
                            {b.contactPhone || b.customerId?.phone || 'No phone'}
                          </p>
                          {b.customerId?.email && <p className="text-muted">{b.customerId.email}</p>}
                        </td>
                        <td className="py-3 pr-3 font-medium">{b.barberId?.name || 'Barber'}</td>
                        <td className="py-3 pr-3 font-mono">
                          <div>{new Date(b.startAt).toLocaleDateString()}</div>
                          <div className="text-muted">
                            {new Date(b.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            {' - '}
                            {new Date(b.plannedEndAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono uppercase">{b.status.replace('_', ' ')}</td>
                        <td className="py-3 font-mono">
                          ${b.totalPriceSnapshot.toFixed(2)} ({b.payment?.method || 'cash'} /{' '}
                          {b.payment?.status?.replace('_', ' ') || 'cash due'})
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {tab === 'users' && summary && (
        <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">
              Registered Users ({(summary.registeredUsers || []).length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-muted uppercase font-mono">
                  <th className="py-2.5 pr-3">Name</th>
                  <th className="py-2.5 pr-3">Email</th>
                  <th className="py-2.5 pr-3">Phone</th>
                  <th className="py-2.5 pr-3">Role</th>
                  <th className="py-2.5 pr-3">Registered At</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(summary.registeredUsers || []).map((u) => (
                  <tr key={u._id}>
                    <td className="py-3 pr-3 font-semibold text-obsidian">{u.name}</td>
                    <td className="py-3 pr-3 font-mono">{u.email}</td>
                    <td className="py-3 pr-3 font-mono">{u.phone}</td>
                    <td className="py-3 pr-3 font-mono uppercase">{u.role}</td>
                    <td className="py-3 pr-3 font-mono text-muted">
                      {new Date(u.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 text-right">
                      {u.role !== 'admin' ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          className="px-2.5 py-1 rounded-md border border-red-200 text-oxblood hover:bg-red-50 font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      ) : (
                        <span className="text-muted font-mono">Protected</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'ai' && summary && (() => {
        const groupedByUser = Object.values(
          (summary.aiUsages || []).reduce((acc, usage) => {
            const uid = usage.customerId?._id || usage.customerId?.email || 'unknown';
            if (!acc[uid]) {
              acc[uid] = {
                userId: uid,
                name: usage.customerId?.name || 'Customer',
                email: usage.customerId?.email || 'N/A',
                phone: usage.customerId?.phone || 'N/A',
                sessions: [],
              };
            }
            acc[uid].sessions.push(usage);
            return acc;
          }, {})
        );

        return (
          <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
            <h2 className="font-display text-lg font-bold">
              AI Model Usage &amp; Recommendations History ({groupedByUser.length} Users /{' '}
              {(summary.aiUsages || []).length} Sessions)
            </h2>
            <div className="space-y-3">
              {groupedByUser.length === 0 ? (
                <p className="text-xs text-muted">No AI recommendation sessions recorded yet.</p>
              ) : (
                groupedByUser.map((group) => {
                  const isOpen = expandedAiUserId === group.userId;
                  return (
                    <div
                      key={group.userId}
                      className="rounded-xl bg-canvas border border-gray-200 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedAiUserId(isOpen ? null : group.userId)}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-white/60 transition-colors"
                      >
                        <div>
                          <p className="text-sm font-bold text-obsidian">
                            {group.name}{' '}
                            <span className="font-normal text-xs text-muted">({group.email})</span>
                          </p>
                          <p className="text-xs font-mono text-muted mt-0.5">
                            Phone: {group.phone} | AI Sessions: {group.sessions.length}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-obsidian shrink-0">
                          <span>{isOpen ? 'Hide History' : 'View History'}</span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-brass-hover" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-brass-hover" />
                          )}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="border-t border-gray-200 bg-white p-4 space-y-3">
                          {group.sessions.map((usage) => (
                            <div
                              key={usage._id}
                              className="p-3 rounded-lg bg-canvas border border-gray-200 text-xs space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono font-semibold text-obsidian">
                                  Used: {new Date(usage.createdAt).toLocaleString()}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-obsidian/10 text-obsidian font-mono font-bold uppercase">
                                  Face Shape: {usage.analysisResult?.faceShape || 'unknown'}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {(usage.analysisResult?.recommendations || []).map((r, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-0.5 rounded bg-obsidian text-brass font-mono text-[11px]"
                                  >
                                    {r.name}
                                    {r.matchScore ? ` (${r.matchScore}%)` : ''}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {tab === 'payments' && summary && (() => {
        const matchesPaymentDate = (p) => {
          if (paymentFilterMode === 'all') return true;
          const d = toLocalYmd(p.appointmentId?.startAt || p.createdAt);
          if (!d) return false;
          if (paymentFilterMode === 'single') return d === paymentDate;
          if (paymentFilterMode === 'range') {
            if (paymentStartDate && d < paymentStartDate) return false;
            if (paymentEndDate && d > paymentEndDate) return false;
            return true;
          }
          return true;
        };

        const filteredCash = (summary.cashPayments || []).filter(matchesPaymentDate);
        const filteredOnline = (summary.onlinePayments || []).filter(matchesPaymentDate);

        const cashPaidTotal = filteredCash
          .filter((p) => p.status === 'paid')
          .reduce((s, p) => s + p.amount, 0);
        const cashDueTotal = filteredCash
          .filter((p) => p.status !== 'paid')
          .reduce((s, p) => s + p.amount, 0);
        const onlinePaidTotal = filteredOnline
          .filter((p) => p.status === 'paid')
          .reduce((s, p) => s + p.amount, 0);
        const onlinePendingTotal = filteredOnline
          .filter((p) => p.status !== 'paid')
          .reduce((s, p) => s + p.amount, 0);
        const totalIncome = cashPaidTotal + onlinePaidTotal;

        return (
          <div className="space-y-5">
            {/* Date Filter & Income Totals */}
            <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold">
                    Cash &amp; Online Income Reconciliation
                  </h2>
                  <p className="text-xs text-muted">
                    Defaults to today. Switch between a single date, custom range, or all dates.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentFilterMode('single');
                      setPaymentDate(todayYmd);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-semibold border ${
                      paymentFilterMode === 'single' && paymentDate === todayYmd
                        ? 'bg-obsidian text-brass border-obsidian'
                        : 'bg-white border-gray-300'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentFilterMode('single')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border ${
                      paymentFilterMode === 'single'
                        ? 'bg-obsidian text-brass border-obsidian'
                        : 'bg-white border-gray-300'
                    }`}
                  >
                    Single Date
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentFilterMode('range')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border ${
                      paymentFilterMode === 'range'
                        ? 'bg-obsidian text-brass border-obsidian'
                        : 'bg-white border-gray-300'
                    }`}
                  >
                    Date Range
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentFilterMode('all')}
                    className={`px-3 py-1.5 rounded-lg font-semibold border ${
                      paymentFilterMode === 'all'
                        ? 'bg-obsidian text-brass border-obsidian'
                        : 'bg-white border-gray-300'
                    }`}
                  >
                    All Dates
                  </button>

                  {paymentFilterMode === 'single' && (
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono bg-white"
                    />
                  )}
                  {paymentFilterMode === 'range' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={paymentStartDate}
                        onChange={(e) => setPaymentStartDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono bg-white"
                      />
                      <span className="text-muted">to</span>
                      <input
                        type="date"
                        value={paymentEndDate}
                        onChange={(e) => setPaymentEndDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono bg-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-obsidian text-white">
                  <span className="text-[11px] uppercase tracking-wider text-brass font-semibold">
                    Total Income (Paid)
                  </span>
                  <p className="font-mono text-2xl font-bold mt-1">${totalIncome.toFixed(2)}</p>
                </div>
                <div className="p-4 rounded-xl bg-canvas border border-gray-200">
                  <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">
                    Cash at Shop (Paid / Due)
                  </span>
                  <p className="font-mono text-xl font-bold text-obsidian mt-1">
                    ${cashPaidTotal.toFixed(2)}{' '}
                    <span className="text-xs text-muted font-normal">
                      / ${cashDueTotal.toFixed(2)} due
                    </span>
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-canvas border border-gray-200">
                  <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">
                    Online (Paid / Pending)
                  </span>
                  <p className="font-mono text-xl font-bold text-obsidian mt-1">
                    ${onlinePaidTotal.toFixed(2)}{' '}
                    <span className="text-xs text-muted font-normal">
                      / ${onlinePendingTotal.toFixed(2)} pending
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-3">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Banknote className="w-5 h-5 text-brass" />
                  Cash at Shop ({filteredCash.length}) — Paid: ${cashPaidTotal.toFixed(2)}
                </h2>
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {filteredCash.length === 0 ? (
                    <p className="text-xs text-muted">No cash payments in selected date range.</p>
                  ) : (
                    filteredCash.map((p) => (
                      <div
                        key={p._id}
                        className="p-3 rounded-lg bg-canvas border border-gray-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-mono font-bold text-obsidian">
                            {p.appointmentId?.bookingRef || 'Booking'} — ${p.amount.toFixed(2)}
                          </p>
                          <p className="text-muted">
                            Date: {toLocalYmd(p.appointmentId?.startAt || p.createdAt)} | Status:{' '}
                            <span className="uppercase font-semibold">
                              {p.status.replace('_', ' ')}
                            </span>
                            {p.collectedBy?.name && ` | By ${p.collectedBy.name}`}
                          </p>
                        </div>
                        <select
                          value={p.status}
                          onChange={(e) => updatePaymentStatus(p._id, e.target.value)}
                          className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs font-semibold ${
                            p.status === 'paid'
                              ? 'bg-emerald/15 text-emerald border-emerald/30'
                              : 'bg-amber/15 text-amber border-amber/30'
                          }`}
                        >
                          <option value="cash_due">Pending (Cash Due)</option>
                          <option value="paid">Paid</option>
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-3">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-brass" />
                  Online ({filteredOnline.length}) — Paid: ${onlinePaidTotal.toFixed(2)} | Pending: $
                  {onlinePendingTotal.toFixed(2)}
                </h2>
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {filteredOnline.length === 0 ? (
                    <p className="text-xs text-muted">No online payments in selected date range.</p>
                  ) : (
                    filteredOnline.map((p) => (
                      <div
                        key={p._id}
                        className="p-3 rounded-lg bg-canvas border border-gray-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-mono font-bold text-obsidian">
                            {p.appointmentId?.bookingRef || 'Booking'} — ${p.amount.toFixed(2)}
                          </p>
                          <p className="text-muted font-mono truncate max-w-[260px]">
                            Date: {toLocalYmd(p.appointmentId?.startAt || p.createdAt)} | Ref:{' '}
                            {p.providerReference || p.stripeSessionId || 'Pending session'}
                          </p>
                        </div>
                        <select
                          value={p.status}
                          onChange={(e) => updatePaymentStatus(p._id, e.target.value)}
                          className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs font-semibold ${
                            p.status === 'paid'
                              ? 'bg-emerald/15 text-emerald border-emerald/30'
                              : 'bg-amber/15 text-amber border-amber/30'
                          }`}
                        >
                          <option value="pending">Pending</option>
                          <option value="paid">Paid</option>
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === 'staff' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Users className="w-5 h-5 text-brass" />
                Barber Accounts ({barbers.length})
              </h2>
              <button
                type="button"
                onClick={openAddBarber}
                className="px-3 py-1.5 rounded-lg bg-obsidian text-brass text-xs font-semibold flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add Barber
              </button>
            </div>
            <div className="space-y-2.5">
              {barbers.map((b) => (
                <div
                  key={b._id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-canvas border border-gray-200/80"
                >
                  <div className="flex items-center gap-3">
                    {b.barberProfile?.avatarUrl ? (
                      <img
                        src={b.barberProfile.avatarUrl}
                        alt={b.name}
                        className="w-10 h-10 rounded-full object-cover border border-gray-300"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-obsidian text-brass flex items-center justify-center text-xs font-bold">
                        {b.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-sm text-obsidian">{b.name}</p>
                      <p className="text-xs text-muted font-mono">
                        {b.barberProfile?.title || 'Barber'} | {b.phone}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditBarber(b)}
                      className="p-1.5 rounded-md border border-gray-300 hover:border-brass text-ink"
                      aria-label="Edit barber"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBarberStatus(b)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold ${
                        b.isActive ? 'bg-emerald/15 text-emerald' : 'bg-red-100 text-oxblood'
                      }`}
                    >
                      {b.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Scissors className="w-5 h-5 text-brass" />
                Service Catalog ({services.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddService(true)}
                className="px-3 py-1.5 rounded-lg bg-obsidian text-brass text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Service
              </button>
            </div>
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {services.map((s) => (
                <div
                  key={s._id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-canvas border border-gray-200/80"
                >
                  <div>
                    <p className="font-semibold text-sm text-obsidian">{s.name}</p>
                    <p className="text-xs text-muted font-mono">
                      {s.category} | {s.baselineDurationMinutes}m + {s.cleanupBufferMinutes}m buffer
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-semibold text-sm text-obsidian">
                      ${s.price.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(s._id)}
                      aria-label={`Remove ${s.name}`}
                      className="p-1.5 rounded-md border border-red-200 text-oxblood hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-surface rounded-xl border border-gray-200 p-5 space-y-3">
          <h2 className="font-display text-lg font-bold">Recent Audit Events</h2>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div
                key={log._id}
                className="p-3 rounded-lg bg-canvas border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-obsidian">{log.action}</span>
                  <span className="text-muted ml-2">
                    ({log.entityType} #{log.entityId})
                  </span>
                  <p className="text-muted">
                    Actor: {log.actorId?.name || log.actorRole} ({log.actorRole})
                  </p>
                </div>
                <span className="font-mono text-muted">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Barber Modal */}
      {barberModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={saveBarber}
            className="bg-surface rounded-2xl max-w-md w-full p-6 space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-display text-xl font-bold">
              {barberModal.mode === 'add' ? 'Add New Barber' : 'Edit Barber Details'}
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input
                type="text"
                required
                value={barberForm.name}
                onChange={(e) => setBarberForm({ ...barberForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            {barberModal.mode === 'add' && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={barberForm.email}
                    onChange={(e) => setBarberForm({ ...barberForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Initial Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={barberForm.password}
                    onChange={(e) => setBarberForm({ ...barberForm, password: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Phone Number</label>
              <input
                type="tel"
                required
                value={barberForm.phone}
                onChange={(e) => setBarberForm({ ...barberForm, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Title</label>
              <input
                type="text"
                value={barberForm.title}
                onChange={(e) => setBarberForm({ ...barberForm, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Portrait Image URL</label>
              <input
                type="url"
                value={barberForm.avatarUrl}
                onChange={(e) => setBarberForm({ ...barberForm, avatarUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Specialties (comma-separated)</label>
              <input
                type="text"
                value={barberForm.specialties}
                onChange={(e) => setBarberForm({ ...barberForm, specialties: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Bio</label>
              <textarea
                rows={2}
                value={barberForm.bio}
                onChange={(e) => setBarberForm({ ...barberForm, bio: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBarberModal(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-obsidian text-brass text-xs font-semibold"
              >
                Save Barber
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Service Modal */}
      {showAddService && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateService}
            className="bg-surface rounded-2xl max-w-md w-full p-6 space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-display text-xl font-bold">Add New Service</h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Service Name</label>
              <input
                type="text"
                required
                value={serviceForm.name}
                onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                placeholder="e.g. Executive Purifying Facial"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={serviceForm.category}
                onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
              >
                <option value="haircut">Haircut</option>
                <option value="fade">Fade</option>
                <option value="beard">Beard</option>
                <option value="shave">Shaving</option>
                <option value="facial">Facial</option>
                <option value="combo">Combo</option>
                <option value="addon">Add-On</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <textarea
                rows={2}
                required
                value={serviceForm.description}
                onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Price ($)</label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  required
                  value={serviceForm.price}
                  onChange={(e) => setServiceForm({ ...serviceForm, price: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Minutes</label>
                <input
                  type="number"
                  min="5"
                  required
                  value={serviceForm.baselineDurationMinutes}
                  onChange={(e) =>
                    setServiceForm({ ...serviceForm, baselineDurationMinutes: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Buffer (m)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={serviceForm.cleanupBufferMinutes}
                  onChange={(e) =>
                    setServiceForm({ ...serviceForm, cleanupBufferMinutes: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold pt-1">
              <input
                type="checkbox"
                checked={serviceForm.isAddon}
                onChange={(e) => setServiceForm({ ...serviceForm, isAddon: e.target.checked })}
                className="w-4 h-4 accent-brass"
              />
              Mark as Optional Add-On
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddService(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-obsidian text-brass text-xs font-semibold"
              >
                Save Service
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
