import axios from 'axios';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Update EXPO_PUBLIC_API_URL in .env to your LAN IP (e.g. http://192.168.1.10:5000/api) for physical Android devices
const DEFAULT_HOST = Platform.OS === 'web' ? 'http://localhost:5000/api' : 'http://10.0.2.2:5000/api';
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_HOST;

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('sb_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
