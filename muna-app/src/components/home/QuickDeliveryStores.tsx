import ShopCard from '@/components/ShopCard';
import React, { memo } from 'react';
import { ScrollView, Text, View } from 'react-native';

interface QuickDeliveryStoresProps {
  shops: any[];
}

const QuickDeliveryStores: React.FC<QuickDeliveryStoresProps> = ({ shops }) => {
  // Only shops within 2km that are open
  let quickShops = shops.filter((s) => s.distance < 2 && s.isOpen);
  
  // Fallback: If no shops within 2km (e.g., location off), show up to 5 open shops
  if (quickShops.length === 0) {
    quickShops = shops.filter((s) => s.isOpen).slice(0, 5);
  }

  if (quickShops.length === 0) return null;

  return (
    <View className="px-4 py-5">
      <View className="flex-row items-center gap-2 mb-3.5">
        <Text className="text-[18px]">⚡</Text>
        <View>
          <Text className="text-[15px] font-black text-slate-900 tracking-tight leading-none">
            Quick Delivery
          </Text>
          <Text className="text-[10px] font-bold text-emerald-600 mt-0.5">
            Open stores near you
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3 pb-2">
        {quickShops.slice(0, 10).map((shop) => (
          <ShopCard compact shop={shop} key={shop._id} />
        ))}
      </ScrollView>
    </View>
  );
};

export default memo(QuickDeliveryStores);
