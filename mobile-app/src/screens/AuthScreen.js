import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { Scissors } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

export default function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.email.trim(), form.password);
      } else {
        await register(form);
      }
    } catch (err) {
      Alert.alert('Authentication Error', err.response?.data?.error || 'Please check your credentials.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerCard}>
        <View style={styles.iconBox}>
          <Scissors color={COLORS.brass} size={28} />
        </View>
        <Text style={styles.brand}>Smart Barber AI</Text>
        <Text style={styles.subtitle}>Executive Grooming & Smart Booking</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>
          {mode === 'login' ? 'Sign In' : 'Create Customer Account'}
        </Text>

        {mode === 'register' && (
          <>
            <TextInput
              style={styles.input}
              placeholder="Full Name"
              value={form.name}
              onChangeText={(name) => setForm({ ...form, name })}
            />
            <TextInput
              style={styles.input}
              placeholder="Contact Number"
              keyboardType="phone-pad"
              value={form.phone}
              onChangeText={(phone) => setForm({ ...form, phone })}
            />
          </>
        )}

        <TextInput
          style={styles.input}
          placeholder="Email Address"
          autoCapitalize="none"
          keyboardType="email-address"
          value={form.email}
          onChangeText={(email) => setForm({ ...form, email })}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          secureTextEntry
          value={form.password}
          onChangeText={(password) => setForm({ ...form, password })}
        />

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={handleSubmit}
          disabled={busy}
        >
          <Text style={styles.primaryBtnText}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Register'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setMode(mode === 'login' ? 'register' : 'login')}
          style={styles.switchBtn}
        >
          <Text style={styles.switchText}>
            {mode === 'login' ? 'New customer? Register here' : 'Already have an account? Sign in'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.canvas,
    padding: 20,
    justifyContent: 'center',
  },
  headerCard: {
    backgroundColor: COLORS.obsidian,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: 'rgba(197,155,39,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  subtitle: { color: COLORS.brass, fontSize: 12, marginTop: 4, letterSpacing: 1 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.obsidian, marginBottom: 14 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  primaryBtn: {
    backgroundColor: COLORS.brass,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: COLORS.obsidian, fontWeight: '700', fontSize: 14 },
  switchBtn: { marginTop: 14, alignItems: 'center' },
  switchText: { color: COLORS.navy, fontSize: 13, fontWeight: '600' },
});
