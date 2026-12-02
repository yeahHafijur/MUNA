import { createContext, useState, useContext, useEffect, useRef } from 'react';
import { requestFirebaseNotificationPermission } from '../firebase';
import { clearSessionQueries } from '../utils/queryClient';
import { socket } from '../utils/socket';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

const getInitialUser = () => {
    try {
        const stored = localStorage.getItem('user');
        return stored && stored !== 'undefined' ? JSON.parse(stored) : null;
    } catch {
        return null;
    }
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(getInitialUser);
    const [token, setToken] = useState(null); // Keep token state for backward compatibility briefly if needed, but not in localStorage
    const accountId = useRef(user?._id || null);
    const pushToken = useRef(null);
    const logoutRequest = useRef(Promise.resolve());

    useEffect(() => {
        let active = true;
        const storedAccount = accountId.current;
        if (!storedAccount) return undefined;
        fetch('/api/auth/me', { credentials: 'include' }).then(async response => {
            if (!active || accountId.current !== storedAccount) return;
            if (response.status === 401) {
                socket.disconnect();
                accountId.current = null;
                setUser(null);
                setToken(null);
                localStorage.removeItem('user');
                await clearSessionQueries();
            } else if (response.ok) {
                const currentUser = await response.json();
                if (!active || accountId.current !== storedAccount) return;
                setUser(currentUser);
                localStorage.setItem('user', JSON.stringify(currentUser));
            }
        }).catch(() => {});
        return () => { active = false; };
    }, []);

    // Auto-sync FCM token on app load for already logged in users
    useEffect(() => {
        const syncFCMToken = async () => {
            if (user && 'Notification' in window) {
                // Only auto-sync if permission is already granted. Do not prompt on every reload!
                if (Notification.permission === 'granted') {
                    try {
                        const fcmToken = await requestFirebaseNotificationPermission();
                    if (fcmToken) {
                        if (accountId.current !== user._id) return;
                        pushToken.current = fcmToken;
                        await fetch('/api/auth/fcm-token', { credentials: 'include', 
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${token}`
                            },
                            body: JSON.stringify({ fcmToken })
                        });
                        console.log("[MUNA Auth] FCM Token auto-synced on startup");
                    }
                } catch (err) {
                    console.error("[MUNA Auth] Auto-sync FCM failed", err);
                }
            }
        }
    };
        syncFCMToken();
    }, [user, token]);

    // Login hone par User data save karne ka function
    const login = async (userData, userToken) => {
        if (accountId.current !== userData._id) {
            socket.disconnect();
            await clearSessionQueries();
        }
        accountId.current = userData._id;
        setUser(userData);
        if (userToken) setToken(userToken); // Some APIs might still return it, but we rely on cookie
        localStorage.setItem('user', JSON.stringify(userData));
        // Token is now set via HttpOnly cookie by the backend!

        const syncPush = async () => {
          try {
            const fcmToken = await requestFirebaseNotificationPermission();
            if (fcmToken && accountId.current === userData._id) {
                pushToken.current = fcmToken;
                // Send FCM token to backend
                await fetch('/api/auth/fcm-token', { credentials: 'include', 
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${userToken}`
                    },
                    body: JSON.stringify({ fcmToken })
                });
                console.log("[MUNA Auth] FCM Token saved to backend");
            }
          } catch (err) {
            console.error("[MUNA Auth] Failed to initialize FCM", err);
          }
        };
        void syncPush();
    };

    const updateUser = userData => {
        if (accountId.current !== userData._id) return;
        setUser(userData);
        localStorage.setItem('user', JSON.stringify(userData));
    };

    // Logout hone par sab delete karne ka function
    const logout = async () => {
        logoutRequest.current = fetch('/api/auth/logout', {
            method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fcmToken: pushToken.current })
        }).catch(err => { console.error('Logout failed on backend', err); });
        socket.disconnect();
        accountId.current = null;
        setUser(null);
        setToken(null);
        localStorage.removeItem('user');
        await clearSessionQueries();
        pushToken.current = null;
        await logoutRequest.current;
    };

    return (
        <AuthContext.Provider value={{ user, token, login, logout, updateUser, waitForLogout: () => logoutRequest.current }}>
            {children}
        </AuthContext.Provider>
    );
};
