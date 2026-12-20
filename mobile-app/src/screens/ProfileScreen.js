import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { User, Mail, Phone, Calendar, LogOut } from 'lucide-react-native';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadBookings = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.get('/bookings/my');
      setAppointments(res.data.appointments || []);
    } catch {
      // ignore transient network errors
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadBookings();
    }, [loadBookings])
  );

  async function cancelBooking(id) {
    try {
      await api.patch(`/bookings/${id}/cancel`);
      loadBookings();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Could not cancel booking.');
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadBookings} />}
    >
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <User color={COLORS.brass} size={28} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{user?.name || 'Customer'}</Text>
          <View style={styles.infoRow}>
            <Mail color={COLORS.muted} size={13} />
            <Text style={styles.infoText}>{user?.email || '-'}</Text>
          </View>
          {!!user?.phone && (
            <View style={styles.infoRow}>
              <Phone color={COLORS.muted} size={13} />
              <Text style={styles.infoText}>{user.phone}</Text>
            </View>
          )}
        </View>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <LogOut color={COLORS.oxblood} size={16} />
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>

      <View style={styles.sectionHeader}>
        <Calendar color={COLORS.obsidian} size={18} />
        <Text style={styles.sectionTitle}>My Appointments ({appointments.length})</Text>
      </View>

      {appointments.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.empty}>No appointments yet. Pull down to refresh.</Text>
        </View>
      ) : (
        appointments.map((appt) => (
          <View key={appt._id} style={styles.bookingCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.ref}>{appt.bookingRef}</Text>
              <Text style={styles.status}>{appt.status.replace('_', ' ').toUpperCase()}</Text>
            </View>
            <Text style={styles.title}>
              {appt.selectedServices.map((s) => s.name).join(' + ')}
            </Text>
            <Text style={styles.meta}>
              Barber: {appt.barberId?.name || 'Barber'} | ${appt.totalPriceSnapshot.toFixed(2)}
            </Text>
            <Text style={styles.meta}>
              {new Date(appt.startAt).toLocaleString()} ({appt.allocatedMinutes} min)
            </Text>
            {appt.payment && (
              <Text style={styles.paymentMeta}>
                Payment: {appt.payment.method.toUpperCase()} —{' '}
                {appt.payment.status.replace('_', ' ').toUpperCase()} ({appt.payment.mode})
              </Text>
            )}
            {appt.status === 'confirmed' && (
              <TouchableOpacity
                onPress={() => cancelBooking(appt._id)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelText}>Cancel Booking</Text>
              </TouchableOpacity>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  profileCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 18, fontWeight: '800', color: COLORS.obsidian },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  infoText: { fontSize: 12, color: COLORS.muted },
  logoutBtn: {
    marginTop: 12,
    marginBottom: 20,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { color: COLORS.oxblood, fontWeight: '700', fontSize: 13 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  empty: { textAlign: 'center', color: COLORS.muted, fontSize: 13 },
  bookingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  ref: { fontSize: 12, fontWeight: '700', color: COLORS.brassHover },
  status: { fontSize: 11, fontWeight: '700', color: COLORS.navy },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.obsidian, marginBottom: 4 },
  meta: { fontSize: 12, color: COLORS.muted, marginBottom: 2 },
  paymentMeta: { fontSize: 11, fontWeight: '600', color: COLORS.obsidian, marginTop: 4 },
  cancelBtn: {
    marginTop: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    alignItems: 'center',
  },
  cancelText: { color: COLORS.oxblood, fontSize: 12, fontWeight: '700' },
});
