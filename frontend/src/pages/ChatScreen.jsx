import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    useInfiniteQuery,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { ArrowLeft, Send, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { socket } from '../utils/socket';
import {
    appendMessage,
    fetchMarketJSON,
    mergeMessages,
    otherParticipant,
} from '../utils/marketplace';
import { MarketError, MarketSignIn } from '../components/market/MarketUI';
import '../components/market/market.css';

export default function ChatScreen() {
    const { sessionId } = useParams(),
        { user } = useAuth();
    if (!user)
        return (
            <div className="market-workspace">
                <MarketSignIn from={'/chat/' + sessionId} />
            </div>
        );
    return (
        <Conversation
            key={user._id + sessionId}
            sessionId={sessionId}
            user={user}
        />
    );
}
function Conversation({ sessionId, user }) {
    const { isCurrentAccount } = useAuth();
    const client = useQueryClient();
    const [text, setText] = useState(''),
        [sending, setSending] = useState(false),
        [error, setError] = useState(''),
        [connected, setConnected] = useState(false);
    const [visible, setVisible] = useState(
        () => document.visibilityState !== 'hidden',
    );
    const end = useRef(null),
        thread = useRef(null),
        lock = useRef(false),
        retry = useRef(null);
    const key = ['market-messages', user._id, sessionId];
    const metadata = useQuery({
        queryKey: ['market-chat', user._id, sessionId],
        queryFn: ({ signal }) =>
            fetchMarketJSON('/api/chat/sessions/' + sessionId, { signal }),
        retry: false,
    });
    const history = useInfiniteQuery({
        queryKey: key,
        initialPageParam: null,
        queryFn: ({ pageParam, signal }) =>
            fetchMarketJSON(
                `/api/chat/sessions/${sessionId}/messages?limit=30` +
                    (pageParam
                        ? '&before=' + encodeURIComponent(pageParam)
                        : ''),
                { signal },
            ),
        getNextPageParam: (page) => page.nextBefore || undefined,
        enabled: !!metadata.data && visible,
        refetchInterval: connected ? false : 45000,
        refetchIntervalInBackground: false,
        staleTime: 0,
    });
    const messages = mergeMessages(history.data?.pages),
        other = otherParticipant(metadata.data, user._id);
    useEffect(() => {
        const change = () => {
            const active = document.visibilityState !== 'hidden';
            setVisible(active);
            if (active) {
                client.invalidateQueries({
                    queryKey: ['market-messages', user._id, sessionId],
                });
                client.invalidateQueries({ queryKey: ['unreadChatCount'] });
            }
        };
        document.addEventListener('visibilitychange', change);
        return () => document.removeEventListener('visibilitychange', change);
    }, [client, sessionId, user._id]);
    useEffect(() => {
        if (!metadata.data) return;
        const queryKey = ['market-messages', user._id, sessionId];
        const connect = () => {
            setConnected(true);
            socket.emit('join_room', sessionId);
            if (document.visibilityState !== 'hidden')
                client.invalidateQueries({ queryKey });
        };
        const disconnect = () => setConnected(false);
        const receive = (message) => {
            if (message.sessionId !== sessionId || !isCurrentAccount(user._id))
                return;
            const nearBottom =
                thread.current &&
                thread.current.scrollHeight -
                    thread.current.scrollTop -
                    thread.current.clientHeight <
                    120;
            client.setQueryData(queryKey, (old) => appendMessage(old, message));
            client.invalidateQueries({ queryKey: ['market-chats'] });
            if (
                message.senderId !== user._id &&
                document.visibilityState !== 'hidden'
            )
                fetchMarketJSON(`/api/chat/sessions/${sessionId}/read`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ messageIds: [message._id] }),
                })
                    .then(() =>
                        client.invalidateQueries({
                            queryKey: ['unreadChatCount'],
                        }),
                    )
                    .catch(() => {});
            if (nearBottom || message.senderId === user._id)
                setTimeout(
                    () => end.current?.scrollIntoView({ block: 'end' }),
                    0,
                );
        };
        const read = (ids) => {
            if (!Array.isArray(ids)) return;
            client.setQueryData(queryKey, (old) =>
                old
                    ? {
                          ...old,
                          pages: old.pages.map((page) => ({
                              ...page,
                              messages: page.messages.map((message) =>
                                  ids.includes(message._id)
                                      ? { ...message, isRead: true }
                                      : message,
                              ),
                          })),
                      }
                    : old,
            );
        };
        socket.on('connect', connect);
        socket.on('disconnect', disconnect);
        socket.on('connect_error', disconnect);
        socket.on('receive_message', receive);
        socket.on('messages_read', read);
        socket.connect();
        if (socket.connected) connect();
        return () => {
            socket.emit('leave_room', sessionId);
            socket.off('connect', connect);
            socket.off('disconnect', disconnect);
            socket.off('connect_error', disconnect);
            socket.off('receive_message', receive);
            socket.off('messages_read', read);
            socket.disconnect();
        };
    }, [client, metadata.data, sessionId, user._id, isCurrentAccount]);
    useEffect(() => {
        if (history.data?.pages.length === 1)
            end.current?.scrollIntoView({ block: 'end' });
    }, [history.data?.pages.length]);
    const send = async (event) => {
        event.preventDefault();
        if (lock.current || !text.trim()) return;
        const value = text.trim();
        if (retry.current?.text !== value)
            retry.current = { text: value, id: crypto.randomUUID() };
        lock.current = true;
        setSending(true);
        setError('');
        try {
            const message = await fetchMarketJSON(
                `/api/chat/sessions/${sessionId}/messages`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        text: value,
                        clientMessageId: retry.current.id,
                    }),
                },
            );
            if (!isCurrentAccount(user._id)) return;
            client.setQueryData(key, (old) => appendMessage(old, message));
            setText('');
            retry.current = null;
            client.invalidateQueries({ queryKey: ['market-chats'] });
            setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 0);
        } catch (error) {
            setError(error.message);
        } finally {
            lock.current = false;
            setSending(false);
        }
    };
    const older = async () => {
        const element = thread.current,
            oldHeight = element?.scrollHeight || 0;
        await history.fetchNextPage();
        requestAnimationFrame(() => {
            if (element) element.scrollTop = element.scrollHeight - oldHeight;
        });
    };
    return (
        <div className="market-chat">
            <header>
                <Link
                    className="market-icon"
                    to="/chat"
                    aria-label="Back to messages"
                    title="Back to messages"
                >
                    <ArrowLeft size={20} />
                </Link>
                <div>
                    <h1>
                        {other?.name ||
                            (metadata.isPending
                                ? 'Loading conversation...'
                                : 'Conversation')}
                    </h1>
                    <p>
                        {metadata.data?.itemId?.title ||
                            metadata.data?.listingSnapshot?.title ||
                            'Listing unavailable'}
                        {metadata.data && !metadata.data.itemId
                            ? ' (unavailable)'
                            : ''}
                    </p>
                </div>
                <button
                    className="market-icon"
                    title="Refresh conversation"
                    aria-label="Refresh conversation"
                    disabled={history.isFetching || metadata.isFetching}
                    onClick={() => {
                        metadata.refetch();
                        history.refetch();
                    }}
                >
                    <RefreshCw size={17} />
                </button>
            </header>
            <div className="market-thread" ref={thread}>
                {metadata.isError ? (
                    <MarketError
                        error={metadata.error}
                        onRetry={() => metadata.refetch()}
                    />
                ) : metadata.isPending || history.isPending ? (
                    <div className="market-state" role="status">
                        Loading messages...
                    </div>
                ) : history.isError ? (
                    <MarketError
                        error={history.error}
                        onRetry={() => history.refetch()}
                    />
                ) : (
                    <>
                        {history.hasNextPage && (
                            <button
                                className="market-button"
                                disabled={history.isFetchingNextPage}
                                onClick={older}
                            >
                                {history.isFetchingNextPage
                                    ? 'Loading...'
                                    : 'Load earlier messages'}
                            </button>
                        )}
                        {!messages.length && (
                            <div className="market-state">No messages yet</div>
                        )}
                        {messages.map((message) => (
                            <div
                                key={message._id}
                                className={
                                    'market-bubble ' +
                                    (message.senderId === user._id
                                        ? 'mine'
                                        : '')
                                }
                            >
                                <p>{message.text}</p>
                                <footer>
                                    <time dateTime={message.createdAt}>
                                        {new Intl.DateTimeFormat('en-IN', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        }).format(new Date(message.createdAt))}
                                    </time>
                                    {message.senderId === user._id &&
                                        (message.isRead ? (
                                            <CheckCheck
                                                size={13}
                                                aria-label="Read"
                                            />
                                        ) : (
                                            <Check
                                                size={13}
                                                aria-label="Sent"
                                            />
                                        ))}
                                </footer>
                            </div>
                        ))}
                    </>
                )}
                <div ref={end} />
            </div>
            {metadata.data && (
                <div className="market-composer">
                    {error && (
                        <p className="market-note" role="alert">
                            {error}
                        </p>
                    )}
                    <form onSubmit={send}>
                        <textarea
                            aria-label="Message"
                            value={text}
                            maxLength={4000}
                            rows={2}
                            disabled={sending || !other}
                            onChange={(event) => setText(event.target.value)}
                            placeholder={
                                other ? 'Message...' : 'Account unavailable'
                            }
                        />
                        <button
                            className="market-button primary"
                            aria-label={
                                sending ? 'Sending message' : 'Send message'
                            }
                            title="Send message"
                            disabled={!text.trim() || sending || !other}
                        >
                            <Send size={19} />
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}
