import { useDestination } from '@/hooks/useDestination';
import ShopCard from '@/components/ShopCard';
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MapPinOff } from 'lucide-react-native';
import api from '@/api/api';

export default function AllStoresScreen() {
    const router = useRouter();
    const { category, lat, lng } = useLocalSearchParams();

    const { destination, ready } = useDestination();
    const latitude = destination?.lat ?? Number(lat), longitude = destination?.lng ?? Number(lng);
    const hasLocation = Number.isFinite(latitude) && Number.isFinite(longitude) &&
        Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
    const params = hasLocation ? { lat: latitude, lng: longitude } : undefined;
    const { data: shops = [], isLoading } = useQuery({
        enabled: ready,
        queryKey: ['shops', params?.lat, params?.lng],
        queryFn: async ({ signal }) => (await api.get('/api/shops', { signal, params })).data,
    });

    const filteredShops = React.useMemo(() => {
        return shops.filter((shop: any) => {
            // Category Filter
            if (!category) return true;
            const shopCat = typeof shop.category === 'object' ? shop.category?.name : shop.category;
            return shopCat === category;
        });
    }, [shops, category]);

    return (
        <View className="flex-1 bg-slate-50">
            {/* Header */}
            <View className="bg-white border-b border-slate-100 pt-12 px-4 pb-4 shadow-sm flex-row items-center gap-3">
                <TouchableOpacity onPress={() => router.back()} className="p-1">
                    <ArrowLeft size={24} color="#0f172a" />
                </TouchableOpacity>
                <View>
                    <Text className="text-[18px] font-black text-slate-900 leading-tight">
                        {category ? `${category} Stores` : 'All Stores'}
                    </Text>
                    <Text className="text-[11px] font-bold text-slate-400 mt-0.5">{filteredShops.length} stores available</Text>
                </View>
            </View>

            <ScrollView className="flex-1 px-4 pt-4" showsVerticalScrollIndicator={false}>
                {isLoading ? (
                    <View className="flex-1 items-center justify-center pt-20">
                        <ActivityIndicator size="large" color="#fbbf24" />
                    </View>
                ) : filteredShops.length === 0 ? (
                    <View className="items-center px-5 py-12 bg-white rounded-[32px] border border-amber-100/50 shadow-sm mt-4">
                        <View className="w-20 h-20 bg-amber-50 rounded-full items-center justify-center mb-5 border border-amber-100">
                            <MapPinOff size={32} color="#b45309" strokeWidth={1.5} />
                        </View>
                        <Text className="text-[20px] font-black text-slate-900 text-center mb-2 tracking-tight">
                            No {category ? category : ''} stores found
                        </Text>
                        <Text className="text-[13px] font-semibold text-slate-500 text-center leading-relaxed mb-8 px-4">
                            We don't have any stores for this category in your area yet. Help us grow by referring a local vendor!
                        </Text>
                        
                        <TouchableOpacity 
                            onPress={() => router.push('/vendor-request')}
                            className="bg-slate-900 w-full py-4 rounded-2xl flex-row items-center justify-center shadow-sm active:bg-slate-800 gap-2"
                        >
                            <Text className="text-white font-black text-[15px]">Refer a Vendor</Text>
                            <Text className="text-amber-400 text-lg leading-none mt-[-2px]">→</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View className="gap-3 pb-10">
                        {filteredShops.map((shop: any) => <ShopCard key={shop._id} shop={shop} />)}
                    </View>
                )}
            </ScrollView>
        </View>
    );
}
