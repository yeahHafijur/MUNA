import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
export function MarketError({ error, onRetry }) {
    return (
        <div className="market-state" role="alert">
            <p>{error?.message || 'Could not load this section'}</p>
            {onRetry && (
                <button className="market-button" onClick={onRetry}>
                    <RefreshCw size={16} />
                    Retry
                </button>
            )}
        </div>
    );
}
export function MarketPagination({ pagination, onPage, busy }) {
    if (!pagination?.total) return null;
    return (
        <div className="market-pagination">
            <span>
                {pagination.total} results · Page {pagination.page} of{' '}
                {pagination.pages}
            </span>
            <div>
                <button
                    className="market-icon"
                    title="Previous page"
                    aria-label="Previous page"
                    disabled={busy || pagination.page <= 1}
                    onClick={() => onPage(pagination.page - 1)}
                >
                    <ChevronLeft size={18} />
                </button>
                <button
                    className="market-icon"
                    title="Next page"
                    aria-label="Next page"
                    disabled={busy || pagination.page >= pagination.pages}
                    onClick={() => onPage(pagination.page + 1)}
                >
                    <ChevronRight size={18} />
                </button>
            </div>
        </div>
    );
}
export function MarketSignIn({ from }) {
    return (
        <div className="market-state">
            <p>Sign in to continue</p>
            <Link
                className="market-button primary"
                to="/login"
                state={{ from }}
            >
                Sign in with Google
            </Link>
        </div>
    );
}
