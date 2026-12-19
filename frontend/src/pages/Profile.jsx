import { usePreferences } from '../hooks/usePreferences';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Package,
    Heart,
    MapPin,
    Settings,
    ChevronRight,
    Pencil,
    Store,
    Shield,
    LogOut,
    Bell,
    Headphones,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/ui/Modal';

export default function Profile() {
    const { t } = usePreferences();
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [confirming, setConfirming] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const busy = useRef(false);
    const signOut = async () => {
        if (busy.current) return;
        busy.current = true;
        setSigningOut(true);
        const result = await logout();
        navigate('/', { replace: true });
        if (result?.serverConfirmed) toast.success('Signed out');
        else
            toast.warning(
                'Signed out locally. Server session revocation could not be confirmed; reconnect and retry sign-out.',
            );
    };
    if (!user)
        return (
            <div className="account-state">
                <img src="/muna-logo-new.png" alt="MUNA" />
                <h2>Your Profile</h2>
                <Link
                    className="account-button primary"
                    to="/login"
                    state={{ from: '/profile' }}
                >
                    Sign in with Google
                </Link>
            </div>
        );
    const rows = [
        [
            Package,
            t('My Orders'),
            '/profile/orders',
            'Track orders and view history',
        ],
        [Heart, t('Wishlist'), '/profile/wishlist', 'Saved items'],
        [
            MapPin,
            t('Saved addresses'),
            '/profile/addresses',
            `${user.savedLocations?.length || 0} saved`,
        ],
        [Bell, t('Notifications'), '/notifications', 'Order updates and messages'],
        [
            Settings,
            t('Account settings'),
            '/profile/settings',
            'Notifications and account security',
        ],
    ];
    return (
        <>
            <div className="account-identity">
                <div className="account-avatar" aria-hidden="true">
                    {(user.name || 'U').charAt(0).toUpperCase()}
                </div>
                <div>
                    <h2>{user.name}</h2>
                    <p>{user.email}</p>
                    <span>{user.phone || 'No phone added'}</span>
                </div>
                <Link
                    className="account-icon"
                    to="/profile/details"
                    title="Edit personal details"
                    aria-label="Edit personal details"
                >
                    <Pencil size={17} />
                </Link>
            </div>
            <section className="account-section">
                {rows.map(([Icon, label, path, description]) => (
                    <Link key={path} to={path} className="account-row">
                        <Icon size={21} />
                        <span>
                            <strong>{label}</strong>
                            <small>{description}</small>
                        </span>
                        <ChevronRight size={17} />
                    </Link>
                ))}
            </section>
            <section className="account-section">
                <h2>
                    {user.role === 'customer' ? 'Sell with MUNA' : 'Workspace'}
                </h2>
                <Link
                    className="account-row"
                    to={
                        user.role === 'vendor'
                            ? '/vendor'
                            : user.role === 'super_admin'
                              ? '/admin'
                              : '/profile/vendor-request'
                    }
                >
                    {user.role === 'super_admin' ? (
                        <Shield size={21} />
                    ) : (
                        <Store size={21} />
                    )}
                    <span>
                        <strong>
                            {user.role === 'vendor'
                                ? 'Vendor dashboard'
                                : user.role === 'super_admin'
                                  ? 'Admin workspace'
                                  : 'Become a seller'}
                        </strong>
                    </span>
                    <ChevronRight size={17} />
                </Link>
            </section>
            <section className="account-section">
                <a className="account-row" href="mailto:ofassam@gmail.com">
                    <Headphones size={21} />
                    <span>
                        <strong>Help & support</strong>
                    </span>
                    <ChevronRight size={17} />
                </a>
                <button
                    className="account-row danger"
                    disabled={signingOut}
                    onClick={() => setConfirming(true)}
                >
                    <LogOut size={21} />
                    <span>
                        <strong>Sign out</strong>
                    </span>
                </button>
            </section>
            <Modal
                isOpen={confirming}
                onClose={() => {
                    if (!busy.current) setConfirming(false);
                }}
                title="Sign out?"
            >
                <div className="account-form">
                    <p>Your active sessions will be signed out.</p>
                    <div className="account-actions">
                        <button
                            className="account-button"
                            disabled={signingOut}
                            onClick={() => setConfirming(false)}
                        >
                            {t('Cancel')}
                        </button>
                        <button
                            className="account-button danger"
                            disabled={signingOut}
                            onClick={signOut}
                        >
                            {signingOut ? 'Signing out...' : 'Sign out'}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
