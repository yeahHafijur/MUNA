import { createContext, useState, useContext, useEffect, useRef, useCallback } from 'react';
import { requestFirebaseNotificationPermission } from '../firebase';
import { clearSessionQueries } from '../utils/queryClient';
import { socket } from '../utils/socket';
import { mergeAccountPatch, mergeSessionSnapshot, accountIdentity } from '../utils/accountWorkspace';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

const getInitialUser = () => {
    try {
        const stored = localStorage.getItem('user');
        return stored && stored !== 'undefined' ? accountIdentity(JSON.parse(stored)) : null;
    } catch {
        return null;
    }
};

const persistIdentity = user => {
    try { if (user) localStorage.setItem('user', JSON.stringify(accountIdentity(user))); else localStorage.removeItem('user'); }
    catch { /* Storage is optional; authentication uses the HttpOnly cookie. */ }
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(getInitialUser);
    const [token, setToken] = useState(null); // Keep token state for backward compatibility briefly if needed, but not in localStorage
    const [sessionStatus, setSessionStatus] = useState(user ? 'checking' : 'guest');
    const [refreshVersion, setRefreshVersion] = useState(0);
    const accountId = useRef(user?._id || null);
    const latestUser = useRef(user);
    const revision = useRef(0);
    const sessionGeneration = useRef(0);
    const fieldRevisions = useRef({});
    const pushToken = useRef(null);
    const logoutRequest = useRef(Promise.resolve());

    useEffect(() => {
        let active = true;
        persistIdentity(latestUser.current);
        const storedAccount = accountId.current;
        const startedRevision = revision.current;
        const startedGeneration = sessionGeneration.current;
        if (!storedAccount) return undefined;
        fetch('/api/auth/me', { credentials: 'include' }).then(async response => {
            if (!active || accountId.current !== storedAccount || sessionGeneration.current !== startedGeneration) return;
            if (response.status === 401) {
                socket.disconnect();
                accountId.current = null;
                sessionGeneration.current++;
                latestUser.current = null;
                revision.current++;
                setUser(null);
                setToken(null);
                setSessionStatus('guest');
                persistIdentity(null);
                await clearSessionQueries();
            } else if (response.ok) {
                const currentUser = await response.json();
                if (!active || accountId.current !== storedAccount || sessionGeneration.current !== startedGeneration) return;
                const next = mergeSessionSnapshot(currentUser, latestUser.current, fieldRevisions.current, startedRevision);
                latestUser.current = next;
                setUser(next);
                setSessionStatus('authenticated');
                persistIdentity(next);
            } else if (active && accountId.current === storedAccount && sessionGeneration.current === startedGeneration) setSessionStatus('error');
        }).catch(() => { if (active && accountId.current === storedAccount && sessionGeneration.current === startedGeneration) setSessionStatus('error'); });
        return () => { active = false; };
    }, [refreshVersion]);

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
            if (!accountId.current) {
                try {
                    const guest = sessionStorage.getItem('muna.destination.guest');
                    if (guest) {
                        localStorage.setItem('muna.destination.' + userData._id, guest);
                        sessionStorage.removeItem('muna.destination.guest');
                    }
                } catch { /* Storage may be unavailable. */ }
            }
        }
        accountId.current = userData._id;
        sessionGeneration.current++;
        latestUser.current = userData;
        revision.current++;
        fieldRevisions.current = {};
        setUser(userData);
        setSessionStatus('authenticated');
        if (userToken) setToken(userToken); // Some APIs might still return it, but we rely on cookie
        persistIdentity(userData);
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

    const updateUser = useCallback(userData => {
        if (accountId.current !== userData._id) return false;
        const next = mergeAccountPatch(latestUser.current, userData);
        if (!next) return false;
        if (next === latestUser.current) return next;
        revision.current++;
        for (const key of ['name', 'phone', 'savedLocations', 'locationsVersion']) {
            if (next[key] !== latestUser.current[key]) fieldRevisions.current[key] = revision.current;
        }
        latestUser.current = next;
        setUser(next);
        persistIdentity(next);
        return next;
    }, []);

    // Logout hone par sab delete karne ka function
    const logout = async () => {
        logoutRequest.current = fetch('/api/auth/logout', {
            method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fcmToken: pushToken.current })
        }).then(response => ({ serverConfirmed: response.ok })).catch(() => ({ serverConfirmed: false }));
        socket.disconnect();
        accountId.current = null;
        sessionGeneration.current++;
        latestUser.current = null;
        revision.current++;
        setUser(null);
        setToken(null);
        setSessionStatus('guest');
        persistIdentity(null);
        await clearSessionQueries();
        pushToken.current = null;
        return await logoutRequest.current;
    };

    const isCurrentAccount = useCallback(id => accountId.current === id, []);
    return (
        <AuthContext.Provider value={{ user, token, login, logout, updateUser, sessionStatus, refreshSession: () => { setSessionStatus('checking'); setRefreshVersion(value => value + 1); }, isCurrentAccount, waitForLogout: () => logoutRequest.current }}>
            {children}
        </AuthContext.Provider>
    );
};
