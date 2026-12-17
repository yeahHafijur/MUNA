import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
    fetchMarketJSON,
    marketPage,
    marketParams,
    otherParticipant,
} from '../utils/marketplace';
import { socket } from '../utils/socket';
import {
    MarketError,
    MarketPagination,
    MarketSignIn,
} from '../components/market/MarketUI';
import '../components/market/market.css';

export default function ChatInbox() {
    const { user } = useAuth(),
        client = useQueryClient();
    const [params, setParams] = useSearchParams(),
        page = marketPage(params.get('page'));
    const inbox = useQuery({
        queryKey: ['market-chats', user?._id, page],
        enabled: !!user,
        queryFn: ({ signal }) =>
            fetchMarketJSON(
                `/api/chat/sessions?paginated=true&page=${page}&limit=20`,
                { signal },
            ),
        staleTime: 5000,
        refetchOnWindowFocus: true,
        refetchInterval: 60000,
        refetchIntervalInBackground: false,
    });
    useEffect(() => {
        if (!user) return;
        const refresh = () => {
            client.invalidateQueries({ queryKey: ['market-chats', user._id] });
            client.invalidateQueries({ queryKey: ['unreadChatCount'] });
        };
        socket.on('chat_updated', refresh);
        socket.on('connect', refresh);
        socket.connect();
        return () => {
            socket.off('chat_updated', refresh);
            socket.off('connect', refresh);
            socket.disconnect();
        };
    }, [client, user]);
    return (
        <div className="market-workspace">
            <header className="market-header">
                <Link
                    className="market-icon"
                    to="/daily-market"
                    title="Back to Daily Market"
                    aria-label="Back to Daily Market"
                >
                    <ArrowLeft size={19} />
                </Link>
                <div>
                    <h1>Messages</h1>
                    <span>Daily Market conversations</span>
                </div>
                <button
                    className="market-icon"
                    title="Refresh conversations"
                    aria-label="Refresh conversations"
                    disabled={!user || inbox.isFetching}
                    onClick={() => inbox.refetch()}
                >
                    <RefreshCw size={17} />
                </button>
            </header>
            {!user ? (
                <MarketSignIn from="/chat" />
            ) : inbox.isPending ? (
                <div className="market-state" role="status">
                    Loading conversations...
                </div>
            ) : inbox.isError ? (
                <MarketError
                    error={inbox.error}
                    onRetry={() => inbox.refetch()}
                />
            ) : (
                <>
                    {!inbox.data.sessions.length && (
                        <div className="market-state">
                            <p>No conversations yet</p>
                            <Link className="market-button" to="/daily-market">
                                Browse nearby listings
                            </Link>
                        </div>
                    )}
                    {inbox.data.sessions.map((session) => {
                        const other = otherParticipant(session, user._id);
                        return (
                            <Link
                                className="market-session"
                                to={'/chat/' + session._id}
                                key={session._id}
                            >
                                <span className="market-avatar">
                                    {(other?.name || '?')
                                        .charAt(0)
                                        .toUpperCase()}
                                </span>
                                <div>
                                    <h2>
                                        {other?.name || 'Account unavailable'}
                                    </h2>
                                    <p>
                                        {session.itemId?.title ||
                                            session.listingSnapshot?.title ||
                                            'Listing unavailable'}
                                    </p>
                                    <p>
                                        {session.lastMessage ||
                                            'No messages yet'}
                                    </p>
                                </div>
                                {session.unreadCount > 0 && (
                                    <small
                                        aria-label={
                                            session.unreadCount +
                                            ' unread messages'
                                        }
                                    >
                                        {session.unreadCount}
                                    </small>
                                )}
                            </Link>
                        );
                    })}
                    <MarketPagination
                        pagination={inbox.data.pagination}
                        busy={inbox.isFetching}
                        onPage={(page) =>
                            setParams(marketParams(params, { page }))
                        }
                    />
                </>
            )}
        </div>
    );
}
