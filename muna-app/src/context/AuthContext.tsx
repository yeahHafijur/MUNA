import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import * as SecureStore from 'expo-secure-store';
import api, { onAuthExpired, setSessionToken, saveStoredSession, clearStoredSession } from '@/api/api';
import { useQueryClient } from '@tanstack/react-query';
import { registerForPushNotificationsAsync } from '@/utils/notifications';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

interface AuthContextType {
  user: any | null;
  token: string | null;
  login: (userData: any, userToken: string) => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();
  const accountId = useRef<string | null>(null);
  const fcmTokenRef = useRef<string | null>(null);

  useEffect(() => onAuthExpired(() => {
    accountId.current = null;
    setUser(null);
    setToken(null);
    void queryClient.cancelQueries();
    queryClient.clear();
  }), [queryClient]);

  // Auto-login on app load
  useEffect(() => {
    const loadUser = async () => {
      try {
        const storedUser = await SecureStore.getItemAsync('user');
        const storedToken = await SecureStore.getItemAsync('token');
        if (storedUser && storedToken) {
          setUser(JSON.parse(storedUser));
          setToken(storedToken);
          accountId.current = JSON.parse(storedUser)._id;
          // Set api header here to ensure it's available for the token call
          setSessionToken(storedToken);
          
          // Try fetching push token quietly in background
          registerForPushNotificationsAsync().then((fcmToken) => {
            if (fcmToken) {
              fcmTokenRef.current = fcmToken;
              api.post('/api/auth/fcm-token', { fcmToken }).catch(console.error);
            }
          });
        }
      } catch (err) {
        console.error('Failed to load user from SecureStore', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadUser();
  }, []);

  const login = async (userData: any, userToken: string) => {
    const saving = saveStoredSession(userData, userToken);
    if (accountId.current !== userData._id) {
      await queryClient.cancelQueries();
      queryClient.clear();
      if (!accountId.current) {
        try {
          const guest = await SecureStore.getItemAsync('muna.destination.guest');
          if (guest) {
            await SecureStore.setItemAsync('muna.destination.' + userData._id, guest);
            await SecureStore.deleteItemAsync('muna.destination.guest');
          }
        } catch { /* Login still works without local storage. */ }
      }
    }
    accountId.current = userData._id;
    setUser(userData);
    setToken(userToken);
    try {
      await saving;
      
      // Fetch FCM Token and send to backend
      const fcmToken = await registerForPushNotificationsAsync();
      if (fcmToken) {
        fcmTokenRef.current = fcmToken;
        await api.post('/api/auth/fcm-token', { fcmToken }).catch(console.error);
      }
    } catch (err) {
      console.error('Failed to save user data or push token', err);
    }
  };

  const logout = async () => {
    accountId.current = null;
    setUser(null);
    setToken(null);
    await queryClient.cancelQueries();
    queryClient.clear();
    try {
      // Revoke the server-side token (bumps tokenVersion) before clearing local storage
      try {
        await api.post('/api/auth/logout', { fcmToken: fcmTokenRef.current }, { headers: { Authorization: `Bearer ${token}` } });
      } catch {
        // Ignore logout API failures — local cleanup still proceeds
      }

      if (accountId.current !== null) return;
      await clearStoredSession();
      fcmTokenRef.current = null;

      // Force Google to forget the session so it asks for the account again next time
      try {
        await GoogleSignin.signOut();
      } catch (e) {
        // Ignore errors if the user wasn't signed in via Google
      }
    } catch (err) {
      console.error('Failed to delete user data', err);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};
