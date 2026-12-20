import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Search,
  Trash2,
  ChevronDown,
  ChevronUp,
  Banknote,
  CreditCard,
  Scissors,
  FileText,
} from 'lucide-react-native';
import api from '../api/client';
import { COLORS } from '../theme/colors';

function toLocalYmd(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function AdminScreen({ section = 'overview' }) {
  const todayYmd = toLocalYmd(new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [summary, setSummary] = useState(null);
  const [barbers, setBarbers] = useState([]);
  const [services, setServices] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Bookings filters
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingDate, setBookingDate] = useState('');

  // AI usage user dropdown
  const [expandedUserId, setExpandedUserId] = useState(null);

  // Cash & Online date filter (defaults to today)
  const [payMode, setPayMode] = useState('single'); // 'single' | 'range' | 'all'
  const [payDate, setPayDate] = useState(todayYmd);
  const [payStart, setPayStart] = useState(todayYmd);
  const [payEnd, setPayEnd] = useState(todayYmd);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [rRes, bRes, sRes, aRes] = await Promise.all([
        api.get('/admin/reports/summary'),
        api.get('/admin/barbers'),
        api.get('/catalog/services?all=true'),
        api.get('/admin/audit-logs'),
      ]);
      setSummary(rRes.data || null);
      setBarbers(bRes.data.barbers || []);
      setServices(sRes.data.services || []);
      setAuditLogs(aRes.data.logs || []);
    } catch {
      // ignore transient errors
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  function confirmRemoveUser(u) {
    Alert.alert('Remove User', `Remove "${u.name}" (${u.email})?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/admin/users/${u._id}`);
            loadAll();
          } catch (err) {
            Alert.alert('Error', err.response?.data?.error || 'Could not remove user.');
          }
        },
      },
    ]);
  }

  async function changePaymentStatus(paymentId, status) {
    try {
      await api.patch(`/admin/payments/${paymentId}/status`, { status });
      loadAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Could not update payment status.');
    }
  }

  async function toggleBarber(b) {
    try {
      await api.patch(`/admin/barbers/${b._id}`, { isActive: !b.isActive });
      loadAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Could not update barber.');
    }
  }

  // Filtered bookings
  const filteredBookings = (summary?.bookings || []).filter((b) => {
    if (bookingDate && toLocalYmd(b.startAt) !== bookingDate) return false;
    if (bookingSearch.trim()) {
      const q = bookingSearch.trim().toLowerCase();
      const name = (b.isWalkIn ? b.walkInCustomerName : b.customerId?.name || '').toLowerCase();
      const ref = (b.bookingRef || '').toLowerCase();
      const phone = (b.contactPhone || b.customerId?.phone || '').toLowerCase();
      if (!name.includes(q) && !ref.includes(q) && !phone.includes(q)) return false;
    }
    return true;
  });

  // Grouped AI usages per user
  const groupedAi = Object.values(
    (summary?.aiUsages || []).reduce((acc, usage) => {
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

  // Filtered payments
  const matchesPayDate = (p) => {
    if (payMode === 'all') return true;
    const d = toLocalYmd(p.appointmentId?.startAt || p.createdAt);
    if (!d) return false;
    if (payMode === 'single') return d === payDate;
    if (payStart && d < payStart) return false;
    if (payEnd && d > payEnd) return false;
    return true;
  };
  const filteredCash = (summary?.cashPayments || []).filter(matchesPayDate);
  const filteredOnline = (summary?.onlinePayments || []).filter(matchesPayDate);
  const cashPaid = filteredCash.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
  const cashDue = filteredCash.filter((p) => p.status !== 'paid').reduce((s, p) => s + p.amount, 0);
  const onlinePaid = filteredOnline.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
  const onlinePending = filteredOnline.filter((p) => p.status !== 'paid').reduce((s, p) => s + p.amount, 0);
  const totalIncome = cashPaid + onlinePaid;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadAll} />}
    >
      {section === 'overview' && summary && (
        <View style={{ gap: 12 }}>
          <View style={styles.heroCard}>
            <Text style={styles.kicker}>ADMIN CONSOLE</Text>
            <Text style={styles.heroTitle}>Shop Operations &amp; KPIs</Text>
            <Text style={styles.heroSub}>Pull down anytime to refresh live figures.</Text>
          </View>

          <View style={styles.kpiGrid}>
            {[
              { label: 'Total Bookings', val: String(summary.kpis.totalBookings) },
              { label: 'Registered Users', val: String(summary.kpis.totalUsers) },
              { label: 'AI Model Uses', val: String(summary.kpis.totalAiUsages) },
              { label: 'Cash Received', val: `$${summary.kpis.cashCollected.toFixed(2)}` },
              { label: 'Cash Due', val: `$${summary.kpis.cashDue.toFixed(2)}` },
              { label: 'Online Paid', val: `$${summary.kpis.onlinePaid.toFixed(2)}` },
            ].map((k) => (
              <View key={k.label} style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>{k.label}</Text>
                <Text style={styles.kpiVal}>{k.val}</Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Service Mix Breakdown</Text>
            {(summary.serviceMix || []).map((item) => (
              <View key={item.name} style={styles.mixRow}>
                <Text style={styles.mixName}>{item.name}</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{item.count}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {section === 'bookings' && (
        <View style={{ gap: 12 }}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Bookings ({filteredBookings.length})</Text>
            <View style={styles.searchWrap}>
              <Search color={COLORS.muted} size={15} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by username, ref, or phone..."
                value={bookingSearch}
                onChangeText={setBookingSearch}
              />
            </View>
            <View style={styles.rowGap}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="Date YYYY-MM-DD"
                value={bookingDate}
                onChangeText={setBookingDate}
              />
              <TouchableOpacity
                onPress={() => setBookingDate(todayYmd)}
                style={styles.smallBtn}
              >
                <Text style={styles.smallBtnText}>Today</Text>
              </TouchableOpacity>
              {(bookingDate || bookingSearch) && (
                <TouchableOpacity
                  onPress={() => {
                    setBookingDate('');
                    setBookingSearch('');
                  }}
                  style={styles.smallBtnOutline}
                >
                  <Text style={styles.smallBtnOutlineText}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {filteredBookings.length === 0 ? (
            <Text style={styles.empty}>No bookings match the current filters.</Text>
          ) : (
            filteredBookings.map((b) => (
              <View key={b._id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.ref}>{b.bookingRef}</Text>
                  <Text style={styles.status}>{b.status.replace('_', ' ').toUpperCase()}</Text>
                </View>
                <Text style={styles.itemTitle}>
                  {b.isWalkIn ? `${b.walkInCustomerName} (Walk-In)` : b.customerId?.name || 'Customer'}
                </Text>
                <Text style={styles.meta}>
                  Phone: {b.contactPhone || b.customerId?.phone || 'N/A'} | Barber:{' '}
                  {b.barberId?.name || 'Barber'}
                </Text>
                <Text style={styles.meta}>
                  {new Date(b.startAt).toLocaleString()} | ${b.totalPriceSnapshot.toFixed(2)} (
                  {b.payment?.method || 'cash'} / {b.payment?.status?.replace('_', ' ') || 'cash due'})
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      {section === 'users_ai' && (
        <View style={{ gap: 16 }}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Registered Users ({(summary?.registeredUsers || []).length})
            </Text>
            {(summary?.registeredUsers || []).map((u) => (
              <View key={u._id} style={styles.userRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{u.name}</Text>
                  <Text style={styles.meta}>
                    {u.email} | {u.phone}
                  </Text>
                  <Text style={styles.meta}>Role: {u.role.toUpperCase()}</Text>
                </View>
                {u.role !== 'admin' ? (
                  <TouchableOpacity
                    onPress={() => confirmRemoveUser(u)}
                    style={styles.removeBtn}
                  >
                    <Trash2 color={COLORS.oxblood} size={14} />
                    <Text style={styles.removeText}>Remove</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.meta}>Protected</Text>
                )}
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              AI Model Usage History ({groupedAi.length} Users)
            </Text>
            {groupedAi.length === 0 ? (
              <Text style={styles.empty}>No AI usage recorded yet.</Text>
            ) : (
              groupedAi.map((group) => {
                const isOpen = expandedUserId === group.userId;
                return (
                  <View key={group.userId} style={styles.aiBox}>
                    <TouchableOpacity
                      onPress={() => setExpandedUserId(isOpen ? null : group.userId)}
                      style={styles.aiHeader}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>{group.name}</Text>
                        <Text style={styles.meta}>
                          {group.email} | {group.sessions.length} session(s)
                        </Text>
                      </View>
                      {isOpen ? (
                        <ChevronUp color={COLORS.brassHover} size={18} />
                      ) : (
                        <ChevronDown color={COLORS.brassHover} size={18} />
                      )}
                    </TouchableOpacity>
                    {isOpen && (
                      <View style={styles.aiDropdown}>
                        {group.sessions.map((s) => (
                          <View key={s._id} style={styles.aiSession}>
                            <Text style={styles.meta}>
                              Used: {new Date(s.createdAt).toLocaleString()}
                            </Text>
                            <Text style={styles.itemTitle}>
                              Shape: {(s.analysisResult?.faceShape || 'unknown').toUpperCase()}
                            </Text>
                            <View style={styles.chipWrap}>
                              {(s.analysisResult?.recommendations || []).map((r, i) => (
                                <View key={i} style={styles.badge}>
                                  <Text style={styles.badgeText}>
                                    {r.name}
                                    {r.matchScore ? ` (${r.matchScore}%)` : ''}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </View>
      )}

      {section === 'payments' && (
        <View style={{ gap: 14 }}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Cash &amp; Online Date Filter</Text>
            <View style={styles.chipWrap}>
              {[
                { id: 'today', label: 'Today' },
                { id: 'single', label: 'Single Date' },
                { id: 'range', label: 'Date Range' },
                { id: 'all', label: 'All Dates' },
              ].map((opt) => {
                const active =
                  opt.id === 'today'
                    ? payMode === 'single' && payDate === todayYmd
                    : payMode === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    onPress={() => {
                      if (opt.id === 'today') {
                        setPayMode('single');
                        setPayDate(todayYmd);
                      } else {
                        setPayMode(opt.id);
                      }
                    }}
                    style={[styles.filterPill, active && styles.filterPillActive]}
                  >
                    <Text style={[styles.filterPillText, active && { color: COLORS.brass }]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {payMode === 'single' && (
              <TextInput
                style={[styles.input, { marginTop: 10, marginBottom: 0 }]}
                placeholder="YYYY-MM-DD"
                value={payDate}
                onChangeText={setPayDate}
              />
            )}
            {payMode === 'range' && (
              <View style={[styles.rowGap, { marginTop: 10 }]}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="Start YYYY-MM-DD"
                  value={payStart}
                  onChangeText={setPayStart}
                />
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="End YYYY-MM-DD"
                  value={payEnd}
                  onChangeText={setPayEnd}
                />
              </View>
            )}

            <View style={styles.incomeBox}>
              <Text style={styles.incomeLabel}>TOTAL INCOME (PAID)</Text>
              <Text style={styles.incomeVal}>${totalIncome.toFixed(2)}</Text>
              <Text style={styles.incomeSplit}>
                Cash: ${cashPaid.toFixed(2)} (${cashDue.toFixed(2)} due) | Online: $
                {onlinePaid.toFixed(2)} (${onlinePending.toFixed(2)} pending)
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.rowGap}>
              <Banknote color={COLORS.brass} size={18} />
              <Text style={styles.sectionTitle}>Cash at Shop ({filteredCash.length})</Text>
            </View>
            {filteredCash.map((p) => {
              const isPaid = p.status === 'paid';
              return (
                <View key={p._id} style={styles.payRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>
                      {p.appointmentId?.bookingRef || 'Booking'} — ${p.amount.toFixed(2)}
                    </Text>
                    <Text style={styles.meta}>
                      {toLocalYmd(p.appointmentId?.startAt || p.createdAt)} |{' '}
                      {p.status.replace('_', ' ').toUpperCase()}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => changePaymentStatus(p._id, isPaid ? 'cash_due' : 'paid')}
                    style={[styles.statusBtn, isPaid ? styles.paidBtn : styles.pendingBtn]}
                  >
                    <Text style={isPaid ? styles.paidText : styles.pendingText}>
                      {isPaid ? 'Paid (Set Pending)' : 'Pending (Mark Paid)'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          <View style={styles.card}>
            <View style={styles.rowGap}>
              <CreditCard color={COLORS.brass} size={18} />
              <Text style={styles.sectionTitle}>Online ({filteredOnline.length})</Text>
            </View>
            {filteredOnline.map((p) => {
              const isPaid = p.status === 'paid';
              return (
                <View key={p._id} style={styles.payRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>
                      {p.appointmentId?.bookingRef || 'Booking'} — ${p.amount.toFixed(2)}
                    </Text>
                    <Text style={styles.meta}>
                      {toLocalYmd(p.appointmentId?.startAt || p.createdAt)} |{' '}
                      {p.status.toUpperCase()}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => changePaymentStatus(p._id, isPaid ? 'pending' : 'paid')}
                    style={[styles.statusBtn, isPaid ? styles.paidBtn : styles.pendingBtn]}
                  >
                    <Text style={isPaid ? styles.paidText : styles.pendingText}>
                      {isPaid ? 'Paid (Set Pending)' : 'Pending (Mark Paid)'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {section === 'staff_audit' && (
        <View style={{ gap: 14 }}>
          <View style={styles.card}>
            <View style={styles.rowGap}>
              <Scissors color={COLORS.brass} size={18} />
              <Text style={styles.sectionTitle}>Barbers ({barbers.length})</Text>
            </View>
            {barbers.map((b) => (
              <View key={b._id} style={styles.payRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{b.name}</Text>
                  <Text style={styles.meta}>
                    {b.barberProfile?.title || 'Barber'} | {b.phone}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => toggleBarber(b)}
                  style={[styles.statusBtn, b.isActive ? styles.paidBtn : styles.pendingBtn]}
                >
                  <Text style={b.isActive ? styles.paidText : styles.pendingText}>
                    {b.isActive ? 'Active' : 'Inactive'}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Service Catalog ({services.length})</Text>
            {services.map((s) => (
              <View key={s._id} style={styles.mixRow}>
                <Text style={styles.mixName}>
                  {s.name} ({s.baselineDurationMinutes}m)
                </Text>
                <Text style={styles.itemTitle}>${s.price.toFixed(2)}</Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <View style={styles.rowGap}>
              <FileText color={COLORS.brass} size={18} />
              <Text style={styles.sectionTitle}>Recent Audit Trail ({auditLogs.length})</Text>
            </View>
            {auditLogs.slice(0, 20).map((log) => (
              <View key={log._id} style={styles.auditRow}>
                <Text style={styles.itemTitle}>
                  {log.action} ({log.entityType})
                </Text>
                <Text style={styles.meta}>
                  By {log.actorId?.name || 'System'} | {new Date(log.createdAt).toLocaleString()}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  heroCard: { backgroundColor: COLORS.obsidian, borderRadius: 16, padding: 18 },
  kicker: { color: COLORS.brass, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  heroTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginTop: 4 },
  heroSub: { color: '#D1D5DB', fontSize: 12, marginTop: 4 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiBox: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: COLORS.muted, textTransform: 'uppercase' },
  kpiVal: { fontSize: 18, fontWeight: '800', color: COLORS.obsidian, marginTop: 4 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.obsidian, marginBottom: 8 },
  mixRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  mixName: { fontSize: 13, fontWeight: '600', color: COLORS.obsidian },
  badge: { backgroundColor: COLORS.obsidian, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: COLORS.brass, fontSize: 11, fontWeight: '700' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 13 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    marginBottom: 8,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  smallBtn: { backgroundColor: COLORS.obsidian, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 },
  smallBtnText: { color: COLORS.brass, fontSize: 12, fontWeight: '700' },
  smallBtnOutline: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  smallBtnOutlineText: { color: COLORS.obsidian, fontSize: 12, fontWeight: '700' },
  empty: { textAlign: 'center', color: COLORS.muted, fontSize: 12, paddingVertical: 16 },
  ref: { fontSize: 12, fontWeight: '700', color: COLORS.brassHover },
  status: { fontSize: 11, fontWeight: '700', color: COLORS.navy },
  itemTitle: { fontSize: 13, fontWeight: '700', color: COLORS.obsidian, marginTop: 2 },
  meta: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  removeText: { color: COLORS.oxblood, fontSize: 11, fontWeight: '700' },
  aiBox: {
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
    overflow: 'hidden',
  },
  aiHeader: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  aiDropdown: { backgroundColor: '#FFFFFF', padding: 10, borderTopWidth: 1, borderTopColor: COLORS.border, gap: 8 },
  aiSession: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  filterPillActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  filterPillText: { fontSize: 11, fontWeight: '700', color: COLORS.obsidian },
  incomeBox: {
    marginTop: 12,
    backgroundColor: COLORS.obsidian,
    borderRadius: 12,
    padding: 14,
  },
  incomeLabel: { color: COLORS.brass, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  incomeVal: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 2 },
  incomeSplit: { color: '#D1D5DB', fontSize: 11, marginTop: 4 },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  statusBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1 },
  paidBtn: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  pendingBtn: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  paidText: { color: COLORS.emerald, fontSize: 11, fontWeight: '700' },
  pendingText: { color: COLORS.amber, fontSize: 11, fontWeight: '700' },
  auditRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
});
