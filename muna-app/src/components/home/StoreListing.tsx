import { usePreferences } from '../../hooks/usePreferences';
import ShopCard from '@/components/ShopCard';
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MapPinOff, X } from 'lucide-react-native';
import { useRouter } from 'expo-router';

interface StoreListingProps {
  sortedShops: any[];
  loading: boolean;
  activeCategory: string;
  setActiveCategory: (category: string) => void;
  limit?: number;
  showViewAll?: boolean;
  userLocation?: { lat: number; lng: number } | null;
}

const StoreListing: React.FC<StoreListingProps> = ({
  sortedShops,
  loading,
  activeCategory,
  setActiveCategory,
  limit,
  showViewAll,
  userLocation,
}) => {
  const router = useRouter();
  const { t } = usePreferences();
    const displayShops = limit ? sortedShops.slice(0, limit) : sortedShops;

  return (
    <View className="px-4 pt-2 pb-6 md:mx-4" id="store-listing">
      {/* ── Section Header ── */}
      <View className="flex-row items-center justify-between mb-5 px-1">
        <View className="flex-col">
          <View className="flex-row items-center gap-2.5">
            <View className="w-1.5 h-6 bg-amber-400 rounded-full" />
            <Text className="text-[18px] font-black text-slate-900 tracking-tight leading-none">
              {activeCategory !== 'All' ? `${activeCategory} Stores` : t('Nearby Shops')}
            </Text>
          </View>
          <Text className="text-[11px] font-bold text-slate-400 mt-1.5 pl-4">
            {sortedShops.length} {sortedShops.length === 1 ? 'store' : 'stores'} available near you
          </Text>
        </View>
        {activeCategory !== 'All' && (
          <Pressable
            className="bg-amber-100/70 px-3 py-1.5 rounded-full flex-row items-center"
            onPress={() => setActiveCategory('All')}>
            <X size={10} color="#b45309" strokeWidth={3} />
            <Text className="text-[11px] font-black text-amber-700 ml-1">Clear</Text>
          </Pressable>
        )}
      </View>

      <View className="gap-3.5">
        {loading ? (
          /* Skeleton loaders */
          [1, 2, 3, 4].map((i) => (
            <View
              key={i}
              className="rounded-[22px] overflow-hidden bg-white border border-slate-100 shadow-sm opacity-50">
              <View className="w-full h-36 bg-slate-200" />
              <View className="p-4 gap-2.5">
                <View className="h-4 bg-slate-200 w-3/4 rounded-full" />
                <View className="h-3 bg-slate-100 w-1/2 rounded-full" />
                <View className="h-3 bg-slate-100 w-1/3 rounded-full" />
              </View>
            </View>
          ))
        ) : sortedShops.length === 0 ? (
          <View className="items-center px-5 py-10 bg-white rounded-[32px] border border-amber-100/50 shadow-sm mx-1">
            <View className="w-20 h-20 bg-amber-50 rounded-full items-center justify-center mb-5 border border-amber-100">
              <MapPinOff size={32} color="#b45309" strokeWidth={1.5} />
            </View>
            <Text className="text-[20px] font-black text-slate-900 text-center mb-2 tracking-tight">
              We aren't here... yet!
            </Text>
            <Text className="text-[13px] font-semibold text-slate-500 text-center leading-relaxed mb-8 px-4">
              MUNA hasn't reached your exact location. Want to be a hero? Help us launch here by referring a local grocery or pharmacy vendor!
            </Text>
            
            <Pressable 
              onPress={() => router.push('/vendor-request')}
              className="bg-slate-900 w-full py-4 rounded-2xl flex-row items-center justify-center shadow-sm active:bg-slate-800 gap-2"
            >
              <Text className="text-white font-black text-[15px]">Refer a Vendor</Text>
              <Text className="text-amber-400 text-lg leading-none mt-[-2px]">→</Text>
            </Pressable>
          </View>
        ) : (
          displayShops.map(shop => <ShopCard shop={shop} key={shop._id} />)
        )}
      </View>

      {/* View All Button */}
      {showViewAll && limit && sortedShops.length > limit && (
        <View className="mt-6 items-center">
          <Pressable
            onPress={() => {
              const locParams = userLocation ? `?lat=${userLocation.lat}&lng=${userLocation.lng}` : '';
              router.push(`/all-stores${locParams}` as any);
            }}
            className="flex-row items-center justify-center gap-2 px-7 py-3.5 bg-slate-900 rounded-2xl active:opacity-80 shadow-sm"
          >
            <Text className="text-white font-black text-[13px]">
              View all {sortedShops.length} stores
            </Text>
            <Text className="text-white text-lg leading-none mt-[-2px]">→</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

export default memo(StoreListing);
