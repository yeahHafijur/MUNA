import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { accountSections } from '../../utils/accountWorkspace';
import './account.css';

export default function AccountLayout() {
    const { user, sessionStatus, refreshSession } = useAuth();
    const { pathname } = useLocation();
    if (!user && pathname !== '/profile')
        return <Navigate to="/login" replace state={{ from: pathname }} />;
    return (
        <div className="account-workspace">
            <header className="account-header">
                <Link
                    to="/"
                    className="account-icon"
                    title="Back to home"
                    aria-label="Back to home"
                >
                    <ArrowLeft size={20} />
                </Link>
                <h1>My Account</h1>
                <img src="/muna-logo-new.png" alt="MUNA" />
            </header>
            {user && (
                <nav className="account-tabs" aria-label="Account sections">
                    {accountSections.map((section) => (
                        <NavLink end to={section.path} key={section.path}>
                            {section.label}
                        </NavLink>
                    ))}
                </nav>
            )}
            <div className="account-page">
                {user && sessionStatus === 'checking' ? (
                    <div className="account-state" role="status">
                        Loading account...
                    </div>
                ) : user && sessionStatus === 'error' ? (
                    <div className="account-state" role="alert">
                        <p>
                            Could not verify your account. Check your
                            connection.
                        </p>
                        <button
                            className="account-button"
                            onClick={refreshSession}
                        >
                            <RefreshCw size={16} />
                            Retry
                        </button>
                    </div>
                ) : (
                    <Outlet />
                )}
            </div>
        </div>
    );
}
