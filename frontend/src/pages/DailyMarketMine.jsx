import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useMarketClock } from '../hooks/useMarketLocation';
import Modal from '../components/ui/Modal';
import {
    MarketError,
    MarketPagination,
    MarketSignIn,
} from '../components/market/MarketUI';
import {
    fetchMarketJSON,
    invalidateMarket,
    listingState,
    marketMoney,
    marketPage,
    marketParams,
    timeLeft,
} from '../utils/marketplace';
import { optimizeImage } from '../utils/imageUtils';

export default function DailyMarketMine() {
    const { user } = useAuth();
    const client = useQueryClient();
    const now = useMarketClock();
    const [params, setParams] = useSearchParams();
    const [deleting, setDeleting] = useState(null),
        [busyId, setBusyId] = useState(null),
        [error, setError] = useState('');
    const lock = useRef(false);
    const page = marketPage(params.get('page')),
        status = ['active', 'soldout', 'expired'].includes(params.get('status'))
            ? params.get('status')
            : 'all';
    const mine = useQuery({
        queryKey: ['market-owned', user?._id, page, status],
        enabled: !!user,
        queryFn: ({ signal }) =>
            fetchMarketJSON(
                `/api/live-bazar/me?paginated=true&page=${page}&limit=20&status=${status}`,
                { signal },
            ),
        refetchOnWindowFocus: true,
        staleTime: 0,
    });
    const update = (changes) => setParams(marketParams(params, changes));
    const mutate = async (item, remove = false) => {
        if (lock.current) return;
        lock.current = true;
        setBusyId(item._id);
        setError('');
        try {
            await fetchMarketJSON(
                '/api/live-bazar/' + item._id + (remove ? '' : '/status'),
                remove
                    ? { method: 'DELETE' }
                    : {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                              status:
                                  item.status === 'active'
                                      ? 'soldout'
                                      : 'active',
                          }),
                      },
            );
            setDeleting(null);
            await invalidateMarket(client);
            toast.success(remove ? 'Listing deleted' : 'Listing updated');
        } catch (error) {
            if (remove) setError(error.message);
            else toast.error(error.message);
        } finally {
            lock.current = false;
            setBusyId(null);
        }
    };
    if (!user) return <MarketSignIn from="/daily-market/mine" />;
    return (
        <>
            <div className="market-heading">
                <h2>My listings</h2>
                <label className="market-field">
                    Status
                    <select
                        aria-label="My listing status"
                        value={status}
                        onChange={(event) =>
                            update({ status: event.target.value })
                        }
                    >
                        <option value="all">All listings</option>
                        <option value="active">Active</option>
                        <option value="soldout">Sold</option>
                        <option value="expired">Expired</option>
                    </select>
                </label>
            </div>
            {mine.isPending ? (
                <div className="market-state" role="status">
                    Loading your listings...
                </div>
            ) : mine.isError ? (
                <MarketError
                    error={mine.error}
                    onRetry={() => mine.refetch()}
                />
            ) : (
                <>
                    {!mine.data.items.length && (
                        <div className="market-state">
                            <p>No listings here yet</p>
                            <Link
                                className="market-button primary"
                                to="/daily-market/post"
                            >
                                Post a listing
                            </Link>
                        </div>
                    )}
                    <div className="market-grid">
                        {mine.data.items.map((item) => {
                            const state = listingState(item, now);
                            return (
                                <article className="market-card" key={item._id}>
                                    <div className="market-card-image">
                                        <img
                                            src={optimizeImage(item.image, 480)}
                                            alt={item.title}
                                            loading="lazy"
                                        />
                                    </div>
                                    <div className="market-card-body">
                                        <h2>{item.title}</h2>
                                        <strong>
                                            {marketMoney(item.price)}
                                        </strong>
                                        <p>
                                            {state === 'active'
                                                ? timeLeft(item.expiresAt, now)
                                                : state === 'soldout'
                                                  ? 'Sold'
                                                  : 'Expired'}
                                        </p>
                                        <div className="market-card-actions">
                                            {state !== 'expired' && (
                                                <button
                                                    className="market-button"
                                                    disabled={!!busyId}
                                                    onClick={() => mutate(item)}
                                                >
                                                    {item.status === 'active'
                                                        ? 'Mark sold'
                                                        : 'Reactivate'}
                                                </button>
                                            )}
                                            {state === 'active' && (
                                                <Link
                                                    className="market-button"
                                                    to={
                                                        '/daily-market/item/' +
                                                        item._id
                                                    }
                                                >
                                                    View
                                                </Link>
                                            )}
                                            <button
                                                className="market-icon"
                                                title={'Delete ' + item.title}
                                                aria-label={
                                                    'Delete ' + item.title
                                                }
                                                disabled={!!busyId}
                                                onClick={() => {
                                                    setDeleting(item);
                                                    setError('');
                                                }}
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                    <MarketPagination
                        pagination={mine.data.pagination}
                        busy={mine.isFetching}
                        onPage={(page) => update({ page })}
                    />
                </>
            )}
            <Modal
                isOpen={!!deleting}
                title="Delete listing?"
                onClose={() => {
                    if (!lock.current) setDeleting(null);
                }}
            >
                <div className="market-form">
                    <p>{deleting?.title}</p>
                    {error && (
                        <p className="market-note" role="alert">
                            {error}
                        </p>
                    )}
                    <div className="market-actions">
                        <button
                            className="market-button"
                            disabled={!!busyId}
                            onClick={() => setDeleting(null)}
                        >
                            Cancel
                        </button>
                        <button
                            className="market-button danger"
                            disabled={!!busyId}
                            onClick={() => mutate(deleting, true)}
                        >
                            {busyId ? 'Deleting...' : 'Delete listing'}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
