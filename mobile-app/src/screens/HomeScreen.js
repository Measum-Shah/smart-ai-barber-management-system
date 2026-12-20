import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Scissors, Sparkles, ArrowRight } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

export default function HomeScreen({ navigation }) {
  const { user } = useAuth();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <Text style={styles.kicker}>SMART BARBER AI</Text>
        <Text style={styles.greeting}>Welcome, {user?.name || 'Guest'}</Text>
        <Text style={styles.subtitle}>
          Choose a service below to book your appointment or try AI-powered hairstyle
          recommendations.
        </Text>
      </View>

      <TouchableOpacity
        style={styles.actionCard}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('Book')}
      >
        <View style={styles.iconBox}>
          <Scissors color={COLORS.brass} size={24} />
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle}>Book Appointment</Text>
          <Text style={styles.cardDesc}>
            Select services, choose your barber, pick a live time slot, and pay by cash or online.
          </Text>
          <View style={styles.ctaRow}>
            <Text style={styles.ctaText}>Open Booking</Text>
            <ArrowRight color={COLORS.brassHover} size={15} />
          </View>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionCard}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('AIStudio')}
      >
        <View style={styles.iconBox}>
          <Sparkles color={COLORS.brass} size={24} />
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle}>AI Style Recommendation & Try-On</Text>
          <Text style={styles.cardDesc}>
            Analyze your face shape, preview 32+ hairstyles with custom hair colors, and book your
            match.
          </Text>
          <View style={styles.ctaRow}>
            <Text style={styles.ctaText}>Open AI Studio</Text>
            <ArrowRight color={COLORS.brassHover} size={15} />
          </View>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  heroCard: {
    backgroundColor: COLORS.obsidian,
    borderRadius: 16,
    padding: 20,
    marginBottom: 4,
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  greeting: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 6,
  },
  subtitle: {
    color: '#D1D5DB',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  actionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.obsidian,
  },
  cardDesc: {
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 18,
    marginTop: 5,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  ctaText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.brassHover,
  },
});
