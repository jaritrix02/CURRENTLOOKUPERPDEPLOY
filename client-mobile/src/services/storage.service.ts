import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/constants';

// ─── Token ───────────────────────────────────────────────────────────────────
export const saveToken = async (token: string): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token);
};

export const getToken = async (): Promise<string | null> => {
  return AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
};

export const removeToken = async (): Promise<void> => {
  await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
};

// ─── Refresh Token ────────────────────────────────────────────────────────────
export const saveRefreshToken = async (token: string): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, token);
};

export const getRefreshToken = async (): Promise<string | null> => {
  return AsyncStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
};

export const removeRefreshToken = async (): Promise<void> => {
  await AsyncStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
};

// ─── User Data ────────────────────────────────────────────────────────────────
export const saveUser = async (user: object): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(user));
};

export const getUser = async <T>(): Promise<T | null> => {
  const data = await AsyncStorage.getItem(STORAGE_KEYS.USER_DATA);
  if (!data) return null;
  try {
    return JSON.parse(data) as T;
  } catch {
    return null;
  }
};

export const removeUser = async (): Promise<void> => {
  await AsyncStorage.removeItem(STORAGE_KEYS.USER_DATA);
};

// ─── Theme Preference ─────────────────────────────────────────────────────────
export const saveThemePref = async (pref: 'light' | 'dark' | 'system'): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEYS.THEME_PREF, pref);
};

export const getThemePref = async (): Promise<'light' | 'dark' | 'system'> => {
  const val = await AsyncStorage.getItem(STORAGE_KEYS.THEME_PREF);
  return (val as 'light' | 'dark' | 'system') ?? 'system';
};

// ─── Biometric ────────────────────────────────────────────────────────────────
export const saveBiometricEnabled = async (enabled: boolean): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEYS.BIOMETRIC_ENABLED, enabled ? '1' : '0');
};

export const getBiometricEnabled = async (): Promise<boolean> => {
  const val = await AsyncStorage.getItem(STORAGE_KEYS.BIOMETRIC_ENABLED);
  return val === '1';
};

// ─── Remember Me ──────────────────────────────────────────────────────────────
export const saveRememberMe = async (email: string): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEYS.REMEMBER_ME, '1');
  await AsyncStorage.setItem(STORAGE_KEYS.LAST_EMAIL, email);
};

export const getRememberedEmail = async (): Promise<string | null> => {
  const remember = await AsyncStorage.getItem(STORAGE_KEYS.REMEMBER_ME);
  if (remember !== '1') return null;
  return AsyncStorage.getItem(STORAGE_KEYS.LAST_EMAIL);
};

export const clearRememberMe = async (): Promise<void> => {
  await AsyncStorage.multiRemove([STORAGE_KEYS.REMEMBER_ME, STORAGE_KEYS.LAST_EMAIL]);
};

// ─── Notification Prefs ───────────────────────────────────────────────────────
export const saveNotificationPrefs = async (prefs: Record<string, boolean>): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATION_PREFS, JSON.stringify(prefs));
};

export const getNotificationPrefs = async (): Promise<Record<string, boolean>> => {
  const data = await AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATION_PREFS);
  if (!data) return {};
  try {
    return JSON.parse(data);
  } catch {
    return {};
  }
};

// ─── Offline Queue ────────────────────────────────────────────────────────────
export interface OfflineAction {
  id: string;
  method: 'POST' | 'PUT' | 'DELETE';
  url: string;
  data?: unknown;
  timestamp: number;
}

export const getOfflineQueue = async (): Promise<OfflineAction[]> => {
  const data = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE);
  if (!data) return [];
  try {
    return JSON.parse(data);
  } catch {
    return [];
  }
};

export const addToOfflineQueue = async (action: OfflineAction): Promise<void> => {
  const queue = await getOfflineQueue();
  queue.push(action);
  await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(queue));
};

export const clearOfflineQueue = async (): Promise<void> => {
  await AsyncStorage.removeItem(STORAGE_KEYS.OFFLINE_QUEUE);
};

// ─── Clear All ────────────────────────────────────────────────────────────────
export const clearAll = async (): Promise<void> => {
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.AUTH_TOKEN,
    STORAGE_KEYS.REFRESH_TOKEN,
    STORAGE_KEYS.USER_DATA,
    STORAGE_KEYS.OFFLINE_QUEUE,
  ]);
};
