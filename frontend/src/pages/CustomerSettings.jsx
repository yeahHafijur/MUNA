import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Shield, Trash2, Headphones } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { requestFirebaseNotificationPermission } from '../firebase';
import { fetchAccountJSON } from '../utils/accountWorkspace';
import Modal from '../components/ui/Modal';

export default function CustomerSettings() {
    const { user, logout, isCurrentAccount } = useAuth();
    const navigate = useNavigate();
    const [permission, setPermission] = useState(() =>
        'Notification' in window ? Notification.permission : 'unsupported',
    );
    const [connecting, setConnecting] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [confirmation, setConfirmation] = useState(false);
    const [typed, setTyped] = useState('');
    const [error, setError] = useState('');
    const busy = useRef(false);
    const connect = async () => {
        if (connecting) return;
        setConnecting(true);
        try {
            const fcmToken = await requestFirebaseNotificationPermission();
            if (!isCurrentAccount(user._id)) return;
            setPermission(
                'Notification' in window
                    ? Notification.permission
                    : 'unsupported',
            );
            if (!fcmToken)
                throw new Error(
                    'Notifications are unavailable or blocked in browser settings',
                );
            await fetchAccountJSON('/api/auth/fcm-token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fcmToken }),
            });
            toast.success('Notifications connected');
        } catch (error) {
            toast.error(error.message);
        } finally {
            setConnecting(false);
        }
    };
    const remove = async (event) => {
        event.preventDefault();
        if (typed !== 'DELETE' || busy.current) return;
        busy.current = true;
        setDeleting(true);
        setError('');
        try {
            await fetchAccountJSON('/api/user/account', { method: 'DELETE' });
            await logout();
            navigate('/', { replace: true });
            toast.success('Account deleted');
        } catch (error) {
            setError(error.message);
        } finally {
            busy.current = false;
            setDeleting(false);
        }
    };
    return (
        <>
            <section className="account-section">
                <h2>Notifications</h2>
                <p className="account-caption">
                    {permission === 'granted'
                        ? 'Browser permission allowed'
                        : permission === 'denied'
                          ? 'Blocked in browser settings'
                          : permission === 'unsupported'
                            ? 'Unsupported browser'
                            : 'Not enabled'}
                </p>
                <div className="account-actions">
                    <Link className="account-button" to="/notifications">
                        Notification inbox
                    </Link>
                    <button
                        className="account-button primary"
                        disabled={connecting || permission === 'unsupported'}
                        onClick={connect}
                    >
                        <Bell size={17} />
                        {connecting ? 'Connecting...' : 'Connect notifications'}
                    </button>
                </div>
            </section>
            <section className="account-section">
                <h2>Privacy & support</h2>
                <Link className="account-row" to="/privacy-policy">
                    <Shield size={20} />
                    <span>
                        <strong>Privacy policy</strong>
                    </span>
                </Link>
                <a className="account-row" href="mailto:ofassam@gmail.com">
                    <Headphones size={20} />
                    <span>
                        <strong>Help & support</strong>
                    </span>
                </a>
            </section>
            <section className="account-section">
                <h2>Account security</h2>
                <p className="account-caption">Google sign-in · {user.email}</p>
                {user.role === 'customer' ? (
                    <button
                        className="account-row danger"
                        onClick={() => {
                            setConfirmation(true);
                            setTyped('');
                            setError('');
                        }}
                    >
                        <Trash2 size={20} />
                        <span>
                            <strong>Delete account</strong>
                        </span>
                    </button>
                ) : (
                    <a className="account-row" href="mailto:ofassam@gmail.com">
                        <Shield size={20} />
                        <span>
                            <strong>Close business account</strong>
                            <small>Contact MUNA support</small>
                        </span>
                    </a>
                )}
            </section>
            <Modal
                isOpen={confirmation}
                onClose={() => {
                    if (!busy.current) setConfirmation(false);
                }}
                title="Delete account?"
            >
                <form className="account-form" onSubmit={remove}>
                    <p>
                        Your profile and saved addresses will be removed.
                        Existing order records are retained. Active orders must
                        be completed or cancelled first.
                    </p>
                    <label className="account-field">
                        Type DELETE
                        <input
                            autoComplete="off"
                            value={typed}
                            onChange={(event) => setTyped(event.target.value)}
                            required
                        />
                    </label>
                    {error && (
                        <p className="account-notice" role="alert">
                            {error}
                        </p>
                    )}
                    <div className="account-actions">
                        <button
                            type="button"
                            className="account-button"
                            disabled={deleting}
                            onClick={() => setConfirmation(false)}
                        >
                            Cancel
                        </button>
                        <button
                            className="account-button danger"
                            disabled={typed !== 'DELETE' || deleting}
                        >
                            {deleting ? 'Deleting...' : 'Delete permanently'}
                        </button>
                    </div>
                </form>
            </Modal>
        </>
    );
}
