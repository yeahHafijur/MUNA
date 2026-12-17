import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMarketClock } from '../hooks/useMarketLocation';
import {
    fetchMarketJSON,
    itemOwnerId,
    listingState,
    marketMoney,
    timeLeft,
} from '../utils/marketplace';
import { MarketError } from '../components/market/MarketUI';
import { optimizeImage } from '../utils/imageUtils';

export default function DailyMarketItemDetail() {
    const { id } = useParams(),
        { user, isCurrentAccount } = useAuth();
    const navigate = useNavigate(),
        client = useQueryClient();
    const now = useMarketClock();
    const [starting, setStarting] = useState(false),
        [error, setError] = useState('');
    const lock = useRef(false);
    const detail = useQuery({
        queryKey: ['market-detail', id],
        queryFn: ({ signal }) =>
            fetchMarketJSON('/api/live-bazar/' + id, { signal }),
        retry: false,
        staleTime: 0,
        refetchOnWindowFocus: true,
    });
    const contact = async () => {
        if (!user || lock.current) return;
        lock.current = true;
        setStarting(true);
        setError('');
        try {
            const session = await fetchMarketJSON('/api/chat/sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId: id }),
            });
            if (!isCurrentAccount(user._id)) return;
            await client.invalidateQueries({ queryKey: ['market-chats'] });
            navigate('/chat/' + session._id);
        } catch (error) {
            setError(error.message);
            if (error.status === 410) detail.refetch();
        } finally {
            lock.current = false;
            setStarting(false);
        }
    };
    if (detail.isPending)
        return (
            <div className="market-state" role="status">
                Loading listing...
            </div>
        );
    if (detail.isError)
        return (
            <>
                <MarketError
                    error={detail.error}
                    onRetry={() => detail.refetch()}
                />
                <Link className="market-button" to="/daily-market">
                    Back to nearby
                </Link>
            </>
        );
    const item = detail.data,
        active = listingState(item, now) === 'active',
        own = itemOwnerId(item) === user?._id;
    const point = item.location?.coordinates;
    return (
        <article className="market-detail">
            <img
                className="market-detail-image"
                src={optimizeImage(item.image, 1000)}
                alt={item.title}
            />
            <div className="market-detail-info">
                <span>
                    {active
                        ? timeLeft(item.expiresAt, now)
                        : 'Listing unavailable'}
                </span>
                <span>{item.area || 'Local listing'}</span>
            </div>
            <h2>{item.title}</h2>
            <div className="market-price">{marketMoney(item.price)}</div>
            <p>{item.description || 'No description added'}</p>
            <p>Seller: {item.userId?.name || 'Account unavailable'}</p>
            <div className="market-actions">
                {point?.length === 2 && (
                    <a
                        className="market-button"
                        href={`https://www.google.com/maps/search/?api=1&query=${point[1]},${point[0]}`}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <MapPin size={16} />
                        Approximate area
                    </a>
                )}
                {own ? (
                    <Link
                        className="market-button primary"
                        to="/daily-market/mine"
                    >
                        Manage listing
                    </Link>
                ) : !user ? (
                    <Link
                        className="market-button primary"
                        to="/login"
                        state={{ from: '/daily-market/item/' + id }}
                    >
                        Sign in to message
                    </Link>
                ) : (
                    <button
                        className="market-button primary"
                        disabled={!active || starting}
                        onClick={contact}
                    >
                        <MessageCircle size={17} />
                        {starting ? 'Opening...' : 'Message seller'}
                    </button>
                )}
            </div>
            {error && (
                <p className="market-note" role="alert">
                    {error}
                </p>
            )}
        </article>
    );
}
