import React, { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import {
    marketAPI,
    marketError,
    marketOwner,
    marketPrice,
    marketState,
} from '@/api/marketplace';
import {
    useMarketForeground,
    useMarketAccountGuard,
} from '@/hooks/useMarketLifecycle';
import {
    MarketScreen,
    MarketLoading,
    MarketFailure,
} from '@/components/market/MarketUI';
import Button from '@/components/ui/Button';

export default function MarketDetail() {
    const isCurrentAccount = useMarketAccountGuard();
    const { id } = useLocalSearchParams<{ id: string }>(),
        router = useRouter(),
        { user } = useAuth(),
        foreground = useMarketForeground();
    const [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    const query = useQuery({
        queryKey: ['market-item', id],
        queryFn: ({ signal }) => marketAPI.detail(id, signal),
        enabled: foreground && /^[a-f\d]{24}$/i.test(id || ''),
        staleTime: 15000,
        refetchInterval: foreground ? 60000 : false,
    });
    const item = query.data;
    const contact = async () => {
        if (busy || !item) return;
        setBusy(true);
        setError('');
        try {
            const session = await marketAPI.start(item._id);
            if (!isCurrentAccount(user?._id)) return;
            router.push({
                pathname: '/chat/[sessionId]',
                params: { sessionId: session._id },
            });
        } catch (error) {
            setError(marketError(error));
            void query.refetch();
        } finally {
            setBusy(false);
        }
    };
    return (
        <MarketScreen title="Listing" back="/daily-market">
            {query.isLoading ? (
                <MarketLoading />
            ) : query.isError ? (
                <MarketFailure
                    error={query.error}
                    retry={() => void query.refetch()}
                />
            ) : !item ? (
                <Text className="p-8 text-center text-slate-500">
                    Listing unavailable
                </Text>
            ) : (
                <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
                    <Image
                        source={{ uri: item.image }}
                        contentFit="contain"
                        style={{
                            width: '100%',
                            aspectRatio: 1,
                            backgroundColor: '#fff',
                        }}
                    />
                    <View className="p-5 gap-4">
                        <Text className="text-2xl font-bold text-slate-900">
                            {item.title}
                        </Text>
                        <Text className="text-2xl font-bold text-slate-900">
                            {marketPrice(item.price)}
                        </Text>
                        <Text className="text-sm text-slate-600">
                            {typeof item.userId === 'string'
                                ? 'Seller'
                                : item.userId.name}
                        </Text>
                        {item.description ? (
                            <Text className="text-base text-slate-700 leading-6">
                                {item.description}
                            </Text>
                        ) : null}
                        <Text className="text-sm text-slate-500">
                            {item.area || 'Approximate area'}
                        </Text>
                        <Button
                            variant="secondary"
                            onPress={() => {
                                const [lng, lat] = item.location.coordinates;
                                void Linking.openURL(
                                    `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
                                ).catch(() => setError('Could not open map'));
                            }}
                        >
                            View approximate area
                        </Button>
                        {marketOwner(item) === user?._id ? (
                            <Button
                                onPress={() =>
                                    router.replace({
                                        pathname: '/daily-market',
                                        params: { view: 'mine' },
                                    })
                                }
                            >
                                Manage my listings
                            </Button>
                        ) : (
                            <Button
                                disabled={marketState(item) !== 'active'}
                                isLoading={busy}
                                onPress={() => void contact()}
                            >
                                {marketState(item) === 'active'
                                    ? 'Message seller'
                                    : 'Listing unavailable'}
                            </Button>
                        )}
                        {error ? (
                            <Text
                                accessibilityRole="alert"
                                className="text-sm text-rose-700"
                            >
                                {error}
                            </Text>
                        ) : null}
                    </View>
                </ScrollView>
            )}
        </MarketScreen>
    );
}
