import React from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import Button from '../ui/Button';
import { marketError, type Pagination } from '@/api/marketplace';

export function MarketScreen({
    title,
    back = '/(tabs)',
    actions,
    children,
}: {
    title: string;
    back?: Href;
    actions?: React.ReactNode;
    children: React.ReactNode;
}) {
    const router = useRouter(),
        insets = useSafeAreaInsets();
    return (
        <View className="flex-1 bg-slate-50">
            <StatusBar style="dark" />
            <View
                style={{ paddingTop: insets.top + 10 }}
                className="bg-white px-4 pb-3 border-b border-slate-200 flex-row items-center gap-3"
            >
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    onPress={() => router.replace(back)}
                    hitSlop={10}
                >
                    <ArrowLeft size={22} color="#334638" />
                </Pressable>
                <Text className="flex-1 text-[18px] font-bold text-slate-900">
                    {title}
                </Text>
                {actions}
            </View>
            {children}
        </View>
    );
}
export function MarketLoading() {
    return (
        <View className="py-16 items-center gap-3">
            <ActivityIndicator color="#d49c10" />
            <Text className="text-sm text-slate-500">Loading...</Text>
        </View>
    );
}
export function MarketFailure({
    error,
    retry,
}: {
    error: unknown;
    retry?: () => void;
}) {
    return (
        <View className="px-5 py-12 items-center gap-4">
            <Text
                accessibilityRole="alert"
                className="text-sm text-rose-700 text-center"
            >
                {marketError(error)}
            </Text>
            {retry && (
                <Button variant="secondary" onPress={retry}>
                    Retry
                </Button>
            )}
        </View>
    );
}
export function MarketPager({
    pagination,
    page,
    onPage,
    busy = false,
}: {
    pagination?: Pagination;
    page: number;
    onPage: (page: number) => void;
    busy?: boolean;
}) {
    if (!pagination?.total) return null;
    return (
        <View className="flex-row items-center justify-between p-4 gap-3">
            <Text className="text-xs text-slate-500">
                {pagination.total} results | {page}/{pagination.pages}
            </Text>
            <View className="flex-row gap-4">
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous page"
                    disabled={busy || page <= 1}
                    onPress={() => onPage(page - 1)}
                    style={{ opacity: busy || page <= 1 ? 0.35 : 1 }}
                >
                    <ChevronLeft size={24} color="#435a47" />
                </Pressable>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next page"
                    disabled={busy || page >= pagination.pages}
                    onPress={() => onPage(page + 1)}
                    style={{
                        opacity: busy || page >= pagination.pages ? 0.35 : 1,
                    }}
                >
                    <ChevronRight size={24} color="#435a47" />
                </Pressable>
            </View>
        </View>
    );
}
