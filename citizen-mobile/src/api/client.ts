import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'resq_citizen_token';

function resolveBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (configured && configured.trim().length > 0) {
    const normalized = configured.trim().replace(/\/+$/, '');
    if (process.env.NODE_ENV === 'production' && !normalized.startsWith('https://')) {
      throw new Error('Production builds require EXPO_PUBLIC_API_BASE_URL to use HTTPS.');
    }
    return normalized;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Production builds require EXPO_PUBLIC_API_BASE_URL to be configured with HTTPS.');
  }
  // Auto-detect laptop LAN IP from Expo Go hostUri so physical phones hit the backend directly
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ??
    (Constants as any).manifest?.debuggerHost;
  if (typeof hostUri === 'string' && hostUri.length > 0) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:8000`;
    }
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }
  return 'http://localhost:8000';
}

export const API_BASE_URL = resolveBaseUrl();

let memoryToken: string | null = null;

export async function setStoredToken(token: string): Promise<void> {
  memoryToken = token;
  if (Platform.OS === 'web') {
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
    } catch {
      // ignore storage errors
    }
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getStoredToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  if (Platform.OS === 'web') {
    try {
      const value = sessionStorage.getItem(TOKEN_KEY);
      memoryToken = value;
      return value;
    } catch {
      return null;
    }
  }
  const value = await SecureStore.getItemAsync(TOKEN_KEY);
  memoryToken = value;
  return value;
}

export async function clearStoredToken(): Promise<void> {
  memoryToken = null;
  if (Platform.OS === 'web') {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore storage errors
    }
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth) {
    const token = await getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Cannot reach backend at ${API_BASE_URL} (timed out). Ensure phone & laptop share the same Wi-Fi.`
      );
    }
    throw new Error(`Network error contacting ${API_BASE_URL}. Check backend is running.`);
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (typeof err.detail === 'string') {
        message = err.detail;
      }
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}
