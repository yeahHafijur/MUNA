import React, { useEffect, useState } from 'react';
import {
    Alert,
    FlatList,
    Modal,
    Pressable,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { MapPin, MessageCircle, Plus, Search, X } from 'lucide-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import {
    marketAPI,
    marketError,
    marketPrice,
    marketState,
    type MarketItem,
} from '@/api/marketplace';
import {
    useMarketForeground,
    useNativeMarketLocation,
} from '@/hooks/useMarketLifecycle';
import {
    MarketScreen,
    MarketFailure,
    MarketLoading,
    MarketPager,
} from '@/components/market/MarketUI';
import Button from '@/components/ui/Button';

export default function DailyMarket() {
    const router = useRouter(),
        params = useLocalSearchParams<{ view?: string }>(),
        { user } = useAuth(),
        client = useQueryClient();
    const foreground = useMarketForeground(),
        gps = useNativeMarketLocation();
    const [view, setView] = useState(
        params.view === 'mine' ? 'mine' : 'nearby',
    );
    const [page, setPage] = useState(1),
        [radius, setRadius] = useState(10),
        [radiusOpen, setRadiusOpen] = useState(false);
    const [draft, setDraft] = useState(''),
        [search, setSearch] = useState(''),
        [busy, setBusy] = useState('');
    const [, tick] = useState(0);
    useEffect(() => {
        if (!foreground) return;
        const timer = setInterval(() => tick((value) => value + 1), 30000);
        return () => clearInterval(timer);
    }, [foreground]);
    useEffect(() => {
        if (params.view === 'mine') {
            setView('mine');
            setPage(1);
        }
    }, [params.view]);
    const query = useQuery({
        queryKey: [
            'market-items',
            user?._id,
            view,
            page,
            radius,
            search,
            gps.location,
        ],
        queryFn: ({ signal }) =>
            view === 'mine'
                ? marketAPI.mine(page, signal)
                : marketAPI.nearby(
                      {
                          lat: gps.location!.lat,
                          lng: gps.location!.lng,
                          radius,
                          search,
                          page,
                      },
                      signal,
                  ),
        enabled: foreground && (view === 'mine' ? !!user : !!gps.location),
        staleTime: 15000,
    });
    const changeView = (next: string) => {
        setView(next);
        setPage(1);
    };
    const change = async (item: MarketItem, remove: boolean) => {
        if (busy) return;
        setBusy(item._id);
        try {
            if (remove) await marketAPI.remove(item._id);
            else
                await marketAPI.status(
                    item._id,
                    item.status === 'active' ? 'soldout' : 'active',
                );
            await client.invalidateQueries({ queryKey: ['market-items'] });
            await client.invalidateQueries({
                queryKey: ['market-item', item._id],
            });
        } catch (error) {
            Alert.alert('Could not update listing', marketError(error));
        } finally {
            setBusy('');
        }
    };
    const items = (query.data?.items || []).filter(
        (item) => view === 'mine' || marketState(item) === 'active',
    );
    return (
        <MarketScreen
            title="Daily Market"
            actions={
                <View className="flex-row gap-5">
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Messages"
                        onPress={() => router.push('/chat')}
                    >
                        <MessageCircle size={23} color="#334638" />
                    </Pressable>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Sell an item"
                        onPress={() => router.push('/daily-market/post')}
                    >
                        <Plus size={25} color="#334638" />
                    </Pressable>
                </View>
            }
        >
            <View className="px-4 py-3 bg-white border-b border-slate-200 gap-3">
                <View className="flex-row gap-2">
                    {[
                        ['nearby', 'Nearby'],
                        ['mine', 'My listings'],
                    ].map(([key, label]) => (
                        <Pressable
                            key={key}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: view === key }}
                            onPress={() => changeView(key)}
                            className={
                                view === key
                                    ? 'flex-1 py-3 rounded-lg bg-amber-300 items-center'
                                    : 'flex-1 py-3 rounded-lg bg-slate-100 items-center'
                            }
                        >
                            <Text className="font-bold text-slate-900">
                                {label}
                            </Text>
                        </Pressable>
                    ))}
                </View>
                {view === 'nearby' && (
                    <>
                        <View className="flex-row items-center gap-2">
                            <TextInput
                                accessibilityLabel="Search listings"
                                placeholder="Search listings"
                                maxLength={100}
                                value={draft}
                                onChangeText={setDraft}
                                onSubmitEditing={() => {
                                    setSearch(draft.trim());
                                    setPage(1);
                                }}
                                returnKeyType="search"
                                className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-slate-900"
                            />
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Search"
                                onPress={() => {
                                    setSearch(draft.trim());
                                    setPage(1);
                                }}
                                className="p-2"
                            >
                                <Search size={22} color="#334638" />
                            </Pressable>
                        </View>
                        <View className="flex-row items-center justify-between gap-2">
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Use current location"
                                disabled={gps.loading}
                                onPress={() => {
                                    setPage(1);
                                    void gps.locate();
                                }}
                                className="flex-row gap-2 items-center py-2"
                            >
                                <MapPin size={17} color="#435a47" />
                                <Text className="text-xs text-slate-600">
                                    {gps.loading
                                        ? 'Locating...'
                                        : gps.location
                                          ? 'Refresh location'
                                          : 'Use my location'}
                                </Text>
                            </Pressable>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Search radius"
                                onPress={() => setRadiusOpen(true)}
                            >
                                <Text className="text-sm font-bold text-slate-800">
                                    Within {radius} km
                                </Text>
                            </Pressable>
                        </View>
                        {gps.error ? (
                            <Text
                                accessibilityRole="alert"
                                className="text-xs text-rose-700"
                            >
                                {gps.error}
                            </Text>
                        ) : null}
                    </>
                )}
            </View>
            {view === 'nearby' && !gps.location ? (
                <View className="p-8 gap-5">
                    <Text className="text-center text-slate-600">
                        Choose your location
                    </Text>
                    <Button
                        isLoading={gps.loading}
                        onPress={() => void gps.locate()}
                    >
                        Use my location
                    </Button>
                </View>
            ) : query.isLoading ? (
                <MarketLoading />
            ) : query.isError ? (
                <MarketFailure
                    error={query.error}
                    retry={() => void query.refetch()}
                />
            ) : (
                <FlatList
                    data={items}
                    numColumns={2}
                    keyExtractor={(item) => item._id}
                    contentContainerStyle={{ padding: 12, paddingBottom: 24 }}
                    columnWrapperStyle={{ gap: 10 }}
                    refreshing={query.isRefetching}
                    onRefresh={() => void query.refetch()}
                    ListEmptyComponent={
                        <Text className="text-center text-slate-500 py-14">
                            {view === 'mine'
                                ? 'No listings yet'
                                : 'No listings in this area'}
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
                        const state = marketState(item),
                            owned = view === 'mine';
                        return (
                            <View
                                style={{ width: '48.5%' }}
                                className="mb-3 bg-white border border-slate-200 rounded-lg overflow-hidden"
                            >
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={item.title}
                                    disabled={state !== 'active'}
                                    onPress={() =>
                                        router.push({
                                            pathname: '/daily-market/[id]',
                                            params: { id: item._id },
                                        })
                                    }
                                >
                                    <Image
                                        source={{ uri: item.image }}
                                        style={{
                                            width: '100%',
                                            aspectRatio: 1,
                                        }}
                                        contentFit="cover"
                                    />
                                    <View className="p-3 gap-1">
                                        <Text
                                            className="text-sm font-bold text-slate-900"
                                            numberOfLines={2}
                                        >
                                            {item.title}
                                        </Text>
                                        <Text className="text-base font-bold text-slate-900">
                                            {marketPrice(item.price)}
                                        </Text>
                                        <Text
                                            className="text-xs text-slate-500"
                                            numberOfLines={1}
                                        >
                                            {owned
                                                ? state === 'soldout'
                                                    ? 'Sold'
                                                    : state === 'expired'
                                                      ? 'Expired'
                                                      : 'Active'
                                                : item.area ||
                                                  `${item.distanceKm ?? 0} km away`}
                                        </Text>
                                    </View>
                                </Pressable>
                                {owned && (
                                    <View className="px-2 pb-2 gap-1">
                                        {state !== 'expired' && (
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                disabled={!!busy}
                                                isLoading={busy === item._id}
                                                onPress={() =>
                                                    void change(item, false)
                                                }
                                            >
                                                {state === 'active'
                                                    ? 'Mark sold'
                                                    : 'Reactivate'}
                                            </Button>
                                        )}
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            disabled={!!busy}
                                            onPress={() =>
                                                Alert.alert(
                                                    'Delete listing?',
                                                    item.title,
                                                    [
                                                        {
                                                            text: 'Cancel',
                                                            style: 'cancel',
                                                        },
                                                        {
                                                            text: 'Delete',
                                                            style: 'destructive',
                                                            onPress: () =>
                                                                void change(
                                                                    item,
                                                                    true,
                                                                ),
                                                        },
                                                    ],
                                                )
                                            }
                                        >
                                            Delete
                                        </Button>
                                    </View>
                                )}
                            </View>
                        );
                    }}
                />
            )}
            <Modal
                visible={radiusOpen}
                transparent
                animationType="fade"
                onRequestClose={() => setRadiusOpen(false)}
            >
                <View className="flex-1 justify-center px-8 bg-black/50">
                    <View className="bg-white rounded-lg p-5 gap-3">
                        <View className="flex-row items-center justify-between">
                            <Text className="text-lg font-bold">
                                Search radius
                            </Text>
                            <Pressable
                                accessibilityLabel="Close"
                                onPress={() => setRadiusOpen(false)}
                            >
                                <X size={22} />
                            </Pressable>
                        </View>
                        {[5, 10, 25, 50, 100].map((value) => (
                            <Button
                                key={value}
                                variant={
                                    radius === value ? 'primary' : 'secondary'
                                }
                                onPress={() => {
                                    setRadius(value);
                                    setPage(1);
                                    setRadiusOpen(false);
                                }}
                            >
                                {`Within ${value} km`}
                            </Button>
                        ))}
                    </View>
                </View>
            </Modal>
        </MarketScreen>
    );
}
