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
import api from '../api/client';
import { COLORS } from '../theme/colors';

export default function VisitsScreen() {
  const [appointments, setAppointments] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadVisits = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.get('/bookings/my');
      setAppointments(res.data.appointments || []);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadVisits();
    }, [loadVisits])
  );

  async function cancelBooking(id) {
    try {
      await api.patch(`/bookings/${id}/cancel`);
      loadVisits();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Could not cancel booking');
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadVisits} />}
    >
      {appointments.length === 0 ? (
        <Text style={styles.empty}>No appointments found. Pull down to refresh.</Text>
      ) : (
        appointments.map((appt) => (
          <View key={appt._id} style={styles.card}>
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
  empty: { textAlign: 'center', color: COLORS.muted, marginTop: 40, fontSize: 13 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: {
    backgroundColor: COLORS.obsidian,
    color: COLORS.brass,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '700',
  },
  status: { fontSize: 11, fontWeight: '700', color: COLORS.emerald },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.obsidian, marginTop: 8 },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 3 },
  paymentMeta: { fontSize: 12, color: COLORS.navy, fontWeight: '600', marginTop: 6 },
  cancelBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  cancelText: { color: COLORS.oxblood, fontSize: 12, fontWeight: '700' },
});
