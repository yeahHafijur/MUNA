import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
    useInfiniteQuery,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Send } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import {
    marketAPI,
    marketError,
    marketOther,
    marketRetryId,
    type MarketMessage,
} from '@/api/marketplace';
import {
    useMarketForeground,
    useMarketAccountGuard,
} from '@/hooks/useMarketLifecycle';
import {
    MarketScreen,
    MarketFailure,
    MarketLoading,
} from '@/components/market/MarketUI';
import Button from '@/components/ui/Button';
import { formatTime } from '@/utils/format';

export default function MarketConversation() {
    const isCurrentAccount = useMarketAccountGuard();
    const { sessionId } = useLocalSearchParams<{ sessionId: string }>(),
        { user } = useAuth(),
        client = useQueryClient(),
        foreground = useMarketForeground(),
        insets = useSafeAreaInsets();
    const [text, setText] = useState(''),
        [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    const lock = useRef(false),
        retry = useRef({ text: '', id: '' });
    const enabled =
        foreground && !!user && /^[a-f\d]{24}$/i.test(sessionId || '');
    const room = useQuery({
        queryKey: ['market-chat', user?._id, sessionId],
        queryFn: ({ signal }) => marketAPI.chat(sessionId, signal),
        enabled,
        staleTime: 10000,
        refetchInterval: foreground ? 45000 : false,
    });
    const key = ['market-messages', user?._id, sessionId];
    const history = useInfiniteQuery({
        queryKey: key,
        initialPageParam: null as string | null,
        queryFn: ({ pageParam, signal }) =>
            marketAPI.messages(sessionId, pageParam, signal),
        getNextPageParam: (last) => last.nextBefore || undefined,
        enabled: enabled && !!room.data,
        staleTime: 0,
        refetchInterval: foreground ? 30000 : false,
    });
    const messages = useMemo(() => {
        const seen = new Set<string>();
        return (history.data?.pages || [])
            .flatMap((page) => [...page.messages].reverse())
            .filter((item) => {
                if (seen.has(item._id)) return false;
                seen.add(item._id);
                return true;
            });
    }, [history.data]);
    useEffect(() => {
        if (!history.dataUpdatedAt) return;
        void client.invalidateQueries({
            queryKey: ['market-chats', user?._id],
        });
    }, [client, user?._id, history.dataUpdatedAt]);
    const other = room.data ? marketOther(room.data, user?._id) : null;
    const send = async () => {
        const value = text.trim();
        if (lock.current || !value || !other || value.length > 4000) return;
        lock.current = true;
        setBusy(true);
        setError('');
        if (retry.current.text !== value)
            retry.current = { text: value, id: marketRetryId() };
        try {
            const message = await marketAPI.send(
                sessionId,
                value,
                retry.current.id,
            );
            if (!isCurrentAccount(user?._id)) return;
            client.setQueryData(key, (data: typeof history.data) =>
                data
                    ? {
                          ...data,
                          pages: data.pages.map((page, index) =>
                              index === 0
                                  ? {
                                        ...page,
                                        messages: [
                                            ...page.messages.filter(
                                                (item) =>
                                                    item._id !== message._id,
                                            ),
                                            message,
                                        ],
                                    }
                                  : page,
                          ),
                      }
                    : data,
            );
            setText('');
            retry.current = { text: '', id: '' };
            void client.invalidateQueries({
                queryKey: ['market-chats', user?._id],
            });
        } catch (error) {
            setError(marketError(error));
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };
    const renderMessage = ({ item }: { item: MarketMessage }) => {
        const mine = item.senderId === user?._id;
        return (
            <View
                className={
                    mine
                        ? 'self-end rounded-lg bg-amber-200 px-3 py-2 my-1'
                        : 'self-start rounded-lg bg-white border border-slate-200 px-3 py-2 my-1'
                }
                style={{ maxWidth: '86%' }}
            >
                <Text className="text-base text-slate-900">{item.text}</Text>
                <Text className="text-[10px] text-slate-500 mt-1 text-right">
                    {formatTime(item.createdAt)}
                    {mine ? (item.isRead ? ' | Read' : ' | Sent') : ''}
                </Text>
            </View>
        );
    };
    return (
        <MarketScreen title={other?.name || 'Conversation'} back="/chat">
            <KeyboardAvoidingView
                className="flex-1"
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {room.isLoading ? (
                    <MarketLoading />
                ) : room.isError ? (
                    <MarketFailure
                        error={room.error}
                        retry={() => void room.refetch()}
                    />
                ) : !room.data ? (
                    <Text className="p-8 text-center">
                        Conversation unavailable
                    </Text>
                ) : (
                    <>
                        <View className="bg-white px-4 py-3 border-b border-slate-200">
                            <Text
                                numberOfLines={1}
                                className="text-sm text-slate-600"
                            >
                                {room.data.itemId?.title ||
                                    room.data.listingSnapshot?.title ||
                                    'Listing unavailable'}
                            </Text>
                        </View>
                        {history.isError ? (
                            <MarketFailure
                                error={history.error}
                                retry={() => void history.refetch()}
                            />
                        ) : history.isLoading ? (
                            <MarketLoading />
                        ) : (
                            <FlatList
                                inverted
                                className="flex-1"
                                data={messages}
                                keyExtractor={(item) => item._id}
                                renderItem={renderMessage}
                                contentContainerStyle={{ padding: 12 }}
                                keyboardShouldPersistTaps="handled"
                                ListEmptyComponent={
                                    <Text className="p-8 text-slate-500 text-center">
                                        No messages yet
                                    </Text>
                                }
                                ListFooterComponent={
                                    history.hasNextPage ? (
                                        <Button
                                            variant="ghost"
                                            isLoading={
                                                history.isFetchingNextPage
                                            }
                                            onPress={() =>
                                                void history.fetchNextPage()
                                            }
                                        >
                                            Earlier messages
                                        </Button>
                                    ) : null
                                }
                            />
                        )}
                        {error ? (
                            <Text
                                accessibilityRole="alert"
                                className="px-4 py-2 text-sm text-rose-700"
                            >
                                {error}
                            </Text>
                        ) : null}
                        {!other ? (
                            <Text className="px-4 py-4 text-slate-500">
                                This account is no longer available
                            </Text>
                        ) : (
                            <View
                                style={{
                                    paddingBottom: Math.max(insets.bottom, 12),
                                }}
                                className="bg-white border-t border-slate-200 px-3 pt-3 flex-row items-end gap-3"
                            >
                                <TextInput
                                    accessibilityLabel="Message"
                                    placeholder="Message"
                                    value={text}
                                    onChangeText={setText}
                                    editable={!busy}
                                    multiline
                                    maxLength={4000}
                                    className="flex-1 bg-slate-100 rounded-lg px-3 py-3 text-base text-slate-900"
                                    style={{ maxHeight: 120 }}
                                />
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={
                                        busy
                                            ? 'Sending message'
                                            : 'Send message'
                                    }
                                    disabled={
                                        busy || !text.trim() || !history.data
                                    }
                                    onPress={() => void send()}
                                    className="bg-amber-300 rounded-lg p-3"
                                    style={{
                                        opacity: busy || !text.trim() ? 0.4 : 1,
                                    }}
                                >
                                    <Send size={23} color="#334638" />
                                </Pressable>
                            </View>
                        )}
                    </>
                )}
            </KeyboardAvoidingView>
        </MarketScreen>
    );
}
