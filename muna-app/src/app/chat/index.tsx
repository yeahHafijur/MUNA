import React, { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { marketAPI, marketOther } from '@/api/marketplace';
import { useMarketForeground } from '@/hooks/useMarketLifecycle';
import {
    MarketScreen,
    MarketFailure,
    MarketLoading,
    MarketPager,
} from '@/components/market/MarketUI';
import { formatDateTime } from '@/utils/format';

export default function MarketChats() {
    const { user } = useAuth(),
        router = useRouter(),
        foreground = useMarketForeground(),
        [page, setPage] = useState(1);
    const query = useQuery({
        queryKey: ['market-chats', user?._id, page],
        queryFn: ({ signal }) => marketAPI.chats(page, signal),
        enabled: !!user && foreground,
        staleTime: 10000,
        refetchInterval: foreground ? 45000 : false,
    });
    return (
        <MarketScreen title="Messages" back="/daily-market">
            {query.isLoading ? (
                <MarketLoading />
            ) : query.isError ? (
                <MarketFailure
                    error={query.error}
                    retry={() => void query.refetch()}
                />
            ) : (
                <FlatList
                    data={query.data?.sessions || []}
                    keyExtractor={(item) => item._id}
                    refreshing={query.isRefetching}
                    onRefresh={() => void query.refetch()}
                    ListEmptyComponent={
                        <Text className="text-center p-10 text-slate-500">
                            No conversations yet
                        </Text>
                    }
                    ListFooterComponent={
                        <MarketPager
                            page={page}
                            pagination={query.data?.pagination}
                            busy={query.isFetching}
                            onPage={setPage}
                        />
                    }
                    renderItem={({ item }) => {
                        const other = marketOther(item, user?._id),
                            image =
                                item.itemId?.image ||
                                item.listingSnapshot?.image;
                        return (
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Chat with ${other?.name || 'Deleted account'}`}
                                onPress={() =>
                                    router.push({
                                        pathname: '/chat/[sessionId]',
                                        params: { sessionId: item._id },
                                    })
                                }
                                className="flex-row gap-3 px-4 py-4 border-b border-slate-200 bg-white"
                            >
                                {image ? (
                                    <Image
                                        source={{ uri: image }}
                                        contentFit="cover"
                                        style={{
                                            width: 56,
                                            height: 56,
                                            borderRadius: 6,
                                        }}
                                    />
                                ) : (
                                    <View className="w-14 h-14 bg-slate-100 rounded-lg" />
                                )}
                                <View className="flex-1 gap-1">
                                    <View className="flex-row justify-between gap-2">
                                        <Text
                                            numberOfLines={1}
                                            className="flex-1 text-sm font-bold text-slate-900"
                                        >
                                            {other?.name || 'Deleted account'}
                                        </Text>
                                        <Text className="text-xs text-slate-500">
                                            {formatDateTime(item.updatedAt)}
                                        </Text>
                                    </View>
                                    <Text
                                        numberOfLines={1}
                                        className="text-xs text-slate-500"
                                    >
                                        {item.itemId?.title ||
                                            item.listingSnapshot?.title ||
                                            'Listing unavailable'}
                                    </Text>
                                    <Text
                                        numberOfLines={1}
                                        className="text-sm text-slate-600"
                                    >
                                        {item.lastMessage ||
                                            'Conversation started'}
                                    </Text>
                                </View>
                                {!!item.unreadCount && (
                                    <View className="self-center rounded-full bg-amber-300 px-2 py-1">
                                        <Text className="text-xs font-bold">
                                            {item.unreadCount}
                                        </Text>
                                    </View>
                                )}
                            </Pressable>
                        );
                    }}
                />
            )}
        </MarketScreen>
    );
}
