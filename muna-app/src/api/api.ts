import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

const API_URL = Constants.expoConfig?.extra?.apiUrl;
let sessionVersion = 0;
const requestSessions = new WeakMap<object, number>();
const expiredListeners = new Set<() => void>();
let storageQueue: Promise<unknown> = Promise.resolve();
const mutateStorage = (operation: () => Promise<void>) => {
  const result = storageQueue.then(operation);
  storageQueue = result.catch(() => {});
  return result;
};
export const onAuthExpired = (listener: () => void) => {
  expiredListeners.add(listener);
  return () => { expiredListeners.delete(listener); };
};
export const setSessionToken = (token: string | null) => {
  sessionVersion++;
  if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete api.defaults.headers.common.Authorization;
};
export const saveStoredSession = (user: unknown, token: string) => {
  setSessionToken(token);
  return mutateStorage(async () => {
    await SecureStore.setItemAsync('user', JSON.stringify(user));
    await SecureStore.setItemAsync('token', token);
  });
};
export const clearStoredSession = () => {
  setSessionToken(null);
  return mutateStorage(async () => {
    await SecureStore.deleteItemAsync('token');
    await SecureStore.deleteItemAsync('user');
  });
};

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Attach token if it exists
api.interceptors.request.use(
  async (config) => {
    await storageQueue;
    const version = sessionVersion;
    try {
      const token = await SecureStore.getItemAsync('token');
      if (version !== sessionVersion) throw new axios.CanceledError('Session changed');
      if (config.url === '/api/auth/logout' && config.headers.Authorization) {
        // Logout must revoke the departing account, even during a rapid account switch.
      } else if (token) config.headers.Authorization = `Bearer ${token}`;
      else delete config.headers.Authorization;
    } catch (error) {
      if (axios.isCancel(error)) throw error;
      delete config.headers.Authorization;
    }
    requestSessions.set(config, version);
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Handle 401 (expired/invalid token)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && error.config && requestSessions.get(error.config) === sessionVersion &&
        error.config.headers?.Authorization === api.defaults.headers.common.Authorization) {
      // Token expired or invalid — clear stored credentials
      try {
        const clearing = clearStoredSession();
        const version = sessionVersion;
        await clearing;
        if (version === sessionVersion) expiredListeners.forEach(listener => listener());
      } catch {
        // Ignore cleanup errors
      }
    }
    return Promise.reject(error);
  }
);

export default api;
