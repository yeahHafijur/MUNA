import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Search, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMarketClock, useMarketLocation } from '../hooks/useMarketLocation';
import { MarketError, MarketPagination } from '../components/market/MarketUI';
import {
    fetchMarketJSON,
    marketMoney,
    marketPage,
    marketParams,
    listingState,
    timeLeft,
} from '../utils/marketplace';
import { optimizeImage } from '../utils/imageUtils';

export default function DailyMarket() {
    const { user } = useAuth();
    const { location, locate, choose, locating, error } = useMarketLocation();
    const now = useMarketClock();
    const [params, setParams] = useSearchParams();
    const page = marketPage(params.get('page')),
        search = (params.get('q') || '').slice(0, 100);
    const radius = ['5', '10', '25', '50', '100'].includes(params.get('radius'))
        ? params.get('radius')
        : '10';
    const query = new URLSearchParams({
        paginated: 'true',
        page,
        limit: 24,
        maxDistance: radius,
        search,
    });
    if (location) {
        query.set('lat', location.lat);
        query.set('lng', location.lng);
    }
    const feed = useQuery({
        queryKey: [
            'market-nearby',
            location?.lat,
            location?.lng,
            query.toString(),
        ],
        queryFn: ({ signal }) =>
            fetchMarketJSON('/api/live-bazar?' + query, { signal }),
        enabled: !!location,
        staleTime: 15000,
        refetchOnWindowFocus: true,
        refetchInterval: 60000,
        refetchIntervalInBackground: false,
    });
    const update = (changes) => setParams(marketParams(params, changes));
    const items = (feed.data?.items || []).filter(
        (item) => listingState(item, now) === 'active',
    );
    return (
        <>
            <div className="market-location">
                <MapPin size={17} />
                <span>{location?.label || 'Choose a nearby location'}</span>
                <button
                    className="market-button"
                    disabled={locating}
                    onClick={locate}
                >
                    {locating ? 'Locating...' : 'Use current GPS'}
                </button>
                {!!user?.savedLocations?.length && (
                    <select
                        aria-label="Market saved location"
                        value=""
                        onChange={(event) => {
                            const saved = user.savedLocations.find(
                                (row) => row._id === event.target.value,
                            );
                            if (saved) {
                                choose({ ...saved, label: saved.name });
                                update({ page: 1 });
                            }
                        }}
                    >
                        <option value="">Saved locations</option>
                        {user.savedLocations.map((saved) => (
                            <option key={saved._id} value={saved._id}>
                                {saved.name}
                            </option>
                        ))}
                    </select>
                )}
            </div>
            {error && (
                <p className="market-note" role="alert">
                    {error}
                </p>
            )}
            <form
                className="market-toolbar"
                onSubmit={(event) => {
                    event.preventDefault();
                    update({ q: new FormData(event.currentTarget).get('q') });
                }}
            >
                <label className="market-field search" key={search}>
                    Search
                    <input
                        name="q"
                        aria-label="Search market"
                        defaultValue={search}
                        maxLength={100}
                        placeholder="What are you looking for?"
                    />
                </label>
                <label className="market-field">
                    Radius
                    <select
                        aria-label="Market radius"
                        value={radius}
                        onChange={(event) =>
                            update({ radius: event.target.value })
                        }
                    >
                        {[5, 10, 25, 50, 100].map((km) => (
                            <option key={km} value={km}>
                                {km} km
                            </option>
                        ))}
                    </select>
                </label>
                <button className="market-button" type="submit">
                    <Search size={17} />
                    Search
                </button>
                <button
                    className="market-icon"
                    type="button"
                    title="Refresh listings"
                    aria-label="Refresh listings"
                    disabled={!location || feed.isFetching}
                    onClick={() => feed.refetch()}
                >
                    <RefreshCw size={17} />
                </button>
            </form>
            {!location ? (
                <div className="market-state">
                    <MapPin size={28} />
                    <p>
                        {locating
                            ? 'Finding your location...'
                            : 'Choose a location to see nearby listings'}
                    </p>
                </div>
            ) : feed.isPending ? (
                <div className="market-state" role="status">
                    Loading nearby listings...
                </div>
            ) : feed.isError ? (
                <MarketError
                    error={feed.error}
                    onRetry={() => feed.refetch()}
                />
            ) : (
                <>
                    {!items.length && (
                        <div className="market-state">
                            <p>No active listings match this area</p>
                            {page > 1 && (
                                <button
                                    className="market-button"
                                    onClick={() => update({ page: 1 })}
                                >
                                    First page
                                </button>
                            )}
                            <Link
                                className="market-button primary"
                                to="/daily-market/post"
                            >
                                Post a listing
                            </Link>
                        </div>
                    )}
                    <div className="market-grid">
                        {items.map((item) => (
                            <Link
                                className="market-card"
                                key={item._id}
                                to={'/daily-market/item/' + item._id}
                            >
                                <div className="market-card-image">
                                    <img
                                        alt={item.title}
                                        src={optimizeImage(item.image, 480)}
                                        loading="lazy"
                                    />
                                </div>
                                <div className="market-card-body">
                                    <div className="market-card-meta">
                                        <span>
                                            {timeLeft(item.expiresAt, now)}
                                        </span>
                                        {item.distanceKm != null && (
                                            <span>{item.distanceKm} km</span>
                                        )}
                                    </div>
                                    <h2>{item.title}</h2>
                                    <strong>{marketMoney(item.price)}</strong>
                                    <p>
                                        {item.area ||
                                            item.userId?.name ||
                                            'Local seller'}
                                    </p>
                                </div>
                            </Link>
                        ))}
                    </div>
                    <MarketPagination
                        pagination={feed.data.pagination}
                        busy={feed.isFetching}
                        onPage={(page) => update({ page })}
                    />
                </>
            )}
        </>
    );
}
