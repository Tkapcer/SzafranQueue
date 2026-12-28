import axios from 'axios';
import { Platform } from 'react-native';
import { storage } from './storage';
import Constants from 'expo-constants';
import { router } from 'expo-router';

const debuggerHost = Constants.expoConfig?.hostUri;
const DEV_IP = debuggerHost?.split(':')[0];

const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'web'
    ? 'http://127.0.0.1:8000/api'
    : `http://${DEV_IP}:8000/api`);

export const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
  withCredentials: false,
});

api.interceptors.request.use(
  async (config) => {
    const token = await storage.getItem('userToken');

    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

let isHandlingUnauthorized = false;
let isHandlingPasswordChange = false;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const data = error.response?.data;
    const url = error.config?.url ?? '';
    const isAuthRoute = url.includes('/login') || url.includes('/logout');
    const isPasswordRoute = url.includes('/profile/password');

    if (status === 401 && !isAuthRoute && !isHandlingUnauthorized) {
      isHandlingUnauthorized = true;

      try {
        await storage.deleteItem('userToken');
        await storage.deleteItem('userData');
        router.replace('/');
      } finally {
        setTimeout(() => {
          isHandlingUnauthorized = false;
        }, 1000);
      }
    } else if (
      status === 403 &&
      data?.code === 'PASSWORD_CHANGE_REQUIRED' &&
      !isAuthRoute &&
      !isPasswordRoute &&
      !isHandlingPasswordChange
    ) {
      isHandlingPasswordChange = true;

      try {
        const userDataString = await storage.getItem('userData');
        if (userDataString) {
          try {
            const parsedUser = JSON.parse(userDataString);
            await storage.setItem(
              'userData',
              JSON.stringify({ ...parsedUser, must_change_password: true })
            );
          } catch {
            // Ignoruj błąd parsowania uszkodzonego JSON-a
          }
        }

        router.replace({
          pathname: '/profile',
          params: { forcePasswordChange: '1' },
        });
      } finally {
        setTimeout(() => {
          isHandlingPasswordChange = false;
        }, 1000);
      }
    }

    return Promise.reject(error);
  }
);