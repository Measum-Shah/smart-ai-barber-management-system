import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api from '../api/client';
import { COLORS } from '../theme/colors';

export default function BarberQueueScreen() {
  const [appointments, setAppointments] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadQueue = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.get('/barber/queue');
      setAppointments(res.data.appointments || []);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadQueue();
    }, [loadQueue])
  );

  async function updateStatus(id, status) {
    try {
      await api.patch(`/barber/appointments/${id}/status`, { status });
      loadQueue();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Could not update status');
    }
  }

  async function confirmCash(id) {
    try {
      await api.patch(`/barber/appointments/${id}/confirm-cash`);
      loadQueue();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Could not confirm cash');
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadQueue} />}
    >
      {appointments.length === 0 ? (
        <Text style={styles.empty}>No assigned appointments for today.</Text>
      ) : (
        appointments.map((appt) => (
          <View key={appt._id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.ref}>{appt.bookingRef}</Text>
              <Text style={styles.status}>{appt.status.replace('_', ' ').toUpperCase()}</Text>
            </View>
            <Text style={styles.title}>
              {appt.isWalkIn ? `${appt.walkInCustomerName} (Walk-In)` : appt.customerId?.name}
            </Text>
            <Text style={styles.meta}>
              {appt.selectedServices.map((s) => s.name).join(' + ')} ({appt.allocatedMinutes}m)
            </Text>
            <View style={styles.actions}>
              {appt.status === 'confirmed' && (
                <TouchableOpacity
                  onPress={() => updateStatus(appt._id, 'checked_in')}
                  style={styles.actionBtn}
                >
                  <Text style={styles.actionText}>Check In</Text>
                </TouchableOpacity>
              )}
              {appt.status === 'checked_in' && (
                <TouchableOpacity
                  onPress={() => updateStatus(appt._id, 'in_progress')}
                  style={styles.actionBtn}
                >
                  <Text style={styles.actionText}>Start</Text>
                </TouchableOpacity>
              )}
              {appt.status === 'in_progress' && (
                <TouchableOpacity
                  onPress={() => updateStatus(appt._id, 'completed')}
                  style={[styles.actionBtn, { backgroundColor: COLORS.emerald }]}
                >
                  <Text style={styles.actionText}>Complete</Text>
                </TouchableOpacity>
              )}
              {appt.payment?.method === 'cash' && appt.payment?.status === 'cash_due' && (
                <TouchableOpacity
                  onPress={() => confirmCash(appt._id)}
                  style={[styles.actionBtn, { backgroundColor: COLORS.brass }]}
                >
                  <Text style={[styles.actionText, { color: COLORS.obsidian }]}>
                    Confirm Cash (${appt.totalPriceSnapshot})
                  </Text>
                </TouchableOpacity>
              )}
            </View>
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
  status: { fontSize: 11, fontWeight: '700', color: COLORS.navy },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.obsidian, marginTop: 8 },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  actionBtn: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  actionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
