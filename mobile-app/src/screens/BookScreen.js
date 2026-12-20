import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
} from 'react-native';
import { Scissors, Clock, Banknote, CreditCard } from 'lucide-react-native';
import api from '../api/client';
import { COLORS } from '../theme/colors';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function BookScreen({ navigation, route }) {
  const recommendedStyleId = route?.params?.recommendedStyleId || null;
  const recommendedStyleName = route?.params?.recommendedStyleName || '';
  const [services, setServices] = useState([]);
  const [barbers, setBarbers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [barberId, setBarberId] = useState('');
  const [date] = useState(todayStr());
  const [availability, setAvailability] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/catalog/services'), api.get('/catalog/barbers')])
      .then(([sRes, bRes]) => {
        const svcs = sRes.data.services || [];
        const brbs = bRes.data.barbers || [];
        setServices(svcs);
        setBarbers(brbs);
        if (svcs[0]) setSelectedIds([svcs[0]._id]);
        if (brbs[0]) setBarberId(brbs[0]._id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!barberId || selectedIds.length === 0) return;
    setSelectedSlot(null);
    api
      .get('/bookings/availability', {
        params: { barberId, date, serviceIds: selectedIds.join(',') },
      })
      .then((res) => setAvailability(res.data))
      .catch(() => setAvailability(null));
  }, [barberId, date, selectedIds]);

  function toggleService(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  }

  async function confirmBooking() {
    if (!selectedSlot) {
      Alert.alert('Select Slot', 'Please select an available time slot.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/bookings', {
        barberId,
        serviceIds: selectedIds,
        startAt: selectedSlot.startAt,
        paymentMethod,
        ...(recommendedStyleId ? { recommendedStyleId } : {}),
      });
      const appt = res.data.appointment;

      if (paymentMethod === 'online') {
        try {
          const checkout = await api.post('/payments/create-checkout', {
            appointmentId: appt._id,
          });
          if (checkout.data.checkoutUrl) {
            await Linking.openURL(checkout.data.checkoutUrl);
          }
        } catch (payErr) {
          Alert.alert(
            'Booking Confirmed (Payment Pending)',
            payErr.response?.data?.error || 'You can complete online payment from My Visits.'
          );
        }
      } else {
        Alert.alert('Booking Confirmed', `Reference: ${appt.bookingRef} (Cash Due at Shop)`);
      }

      navigation.navigate('Profile');
    } catch (err) {
      Alert.alert('Booking Failed', err.response?.data?.error || 'Slot may no longer be available.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {!!recommendedStyleName && (
        <View style={[styles.card, styles.cardActive, { marginBottom: 14 }]}>
          <Text style={[styles.cardTitle, { color: COLORS.brassHover }]}>
            AI Recommended Style: {recommendedStyleName}
          </Text>
        </View>
      )}
      <Text style={styles.sectionTitle}>1. Select Services</Text>
      {services.map((svc) => {
        const active = selectedIds.includes(svc._id);
        return (
          <TouchableOpacity
            key={svc._id}
            onPress={() => toggleService(svc._id)}
            style={[styles.card, active && styles.cardActive]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.rowGap}>
                <Scissors color={COLORS.brass} size={16} />
                <Text style={styles.cardTitle}>{svc.name}</Text>
              </View>
              <Text style={styles.price}>${svc.price}</Text>
            </View>
            <Text style={styles.meta}>
              {svc.baselineDurationMinutes}m service
              {svc.cleanupBufferMinutes > 0 ? ` + ${svc.cleanupBufferMinutes}m cleanup` : ''}
            </Text>
          </TouchableOpacity>
        );
      })}

      <Text style={styles.sectionTitle}>2. Choose Barber</Text>
      <View style={styles.chipRow}>
        {barbers.map((b) => (
          <TouchableOpacity
            key={b._id}
            onPress={() => setBarberId(b._id)}
            style={[styles.chip, barberId === b._id && styles.chipActive]}
          >
            <Text style={[styles.chipText, barberId === b._id && styles.chipTextActive]}>
              {b.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionTitle}>3. Available Slots ({date})</Text>
      <View style={styles.slotGrid}>
        {(availability?.slots || []).slice(0, 20).map((slot) => {
          const active = selectedSlot?.startAt === slot.startAt;
          return (
            <TouchableOpacity
              key={slot.startAt}
              onPress={() => setSelectedSlot(slot)}
              style={[styles.slotBtn, active && styles.slotBtnActive]}
            >
              <Text style={[styles.slotText, active && styles.slotTextActive]}>
                {slot.startLabel}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {availability?.allocation && (
        <View style={styles.summaryCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <Clock color={COLORS.brass} size={16} />
              <Text style={styles.summaryLabel}>
                {availability.allocation.serviceMinutes}m +{' '}
                {availability.allocation.cleanupBufferMinutes}m cleanup
              </Text>
            </View>
            <Text style={styles.summaryTotal}>
              ${availability.allocation.totalPrice.toFixed(2)}
            </Text>
          </View>
        </View>
      )}

      <Text style={styles.sectionTitle}>4. Payment Method</Text>
      <View style={styles.chipRow}>
        <TouchableOpacity
          onPress={() => setPaymentMethod('cash')}
          style={[styles.payBtn, paymentMethod === 'cash' && styles.payBtnActive]}
        >
          <Banknote color={paymentMethod === 'cash' ? COLORS.brass : COLORS.ink} size={16} />
          <Text style={[styles.chipText, paymentMethod === 'cash' && styles.chipTextActive]}>
            Cash at Shop
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setPaymentMethod('online')}
          style={[styles.payBtn, paymentMethod === 'online' && styles.payBtnActive]}
        >
          <CreditCard color={paymentMethod === 'online' ? COLORS.brass : COLORS.ink} size={16} />
          <Text style={[styles.chipText, paymentMethod === 'online' && styles.chipTextActive]}>
            Online (Sandbox)
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        onPress={confirmBooking}
        disabled={submitting || !selectedSlot}
        style={[styles.confirmBtn, (!selectedSlot || submitting) && { opacity: 0.5 }]}
      >
        <Text style={styles.confirmBtnText}>
          {submitting ? 'Confirming...' : 'Confirm Appointment'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.obsidian, marginTop: 14, marginBottom: 8 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardActive: { borderColor: COLORS.brass, backgroundColor: 'rgba(197,155,39,0.08)' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '600', color: COLORS.obsidian },
  price: { fontSize: 14, fontWeight: '700', color: COLORS.obsidian },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  chipText: { fontSize: 13, fontWeight: '600', color: COLORS.ink },
  chipTextActive: { color: COLORS.brass },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  slotBtnActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  slotText: { fontSize: 12, fontWeight: '600', color: COLORS.ink },
  slotTextActive: { color: COLORS.brass },
  summaryCard: {
    backgroundColor: COLORS.obsidian,
    borderRadius: 12,
    padding: 14,
    marginTop: 14,
  },
  summaryLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  summaryTotal: { color: COLORS.brass, fontSize: 16, fontWeight: '700' },
  payBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  payBtnActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  confirmBtn: {
    backgroundColor: COLORS.brass,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  confirmBtnText: { color: COLORS.obsidian, fontWeight: '700', fontSize: 15 },
});
