import { usePreferences } from '../hooks/usePreferences';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowUpRight, MapPin, Star, Store } from 'lucide-react-native';
import { getImageUrl } from '@/utils/format';
import { Shop } from '@/types';

export function ShopStatus({ shop }: { shop: Shop }) {
  const { t } = usePreferences();
  return (
    <View className="flex-row items-center gap-3">
      <Text className={`text-[11px] font-extrabold ${shop.isOpen ? 'text-emerald-700' : 'text-slate-500'}`}>
        ●  {t(shop.isOpen ? 'Open now' : 'Closed')}
      </Text>
      {Number(shop.rating) > 0 && (
        <View className="flex-row gap-1 items-center">
          <Star size={13} color="#b45309" fill="#fbbf24" />
          <Text className="text-[11px] font-bold text-slate-900">{shop.rating}</Text>
        </View>
      )}
    </View>
  );
}

export default function ShopCard({ shop, compact }: { shop: Shop; compact?: boolean }) {
  const router = useRouter();
  const { lowData } = usePreferences();
    const [failed, setFailed] = useState<string>();
  const image = getImageUrl(shop.image, lowData, 300);
  const km = shop.distance;
  const distance = typeof km === 'number' && Number.isFinite(km) && km >= 0
    ? (km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km') : '';
  const category = typeof shop.category === 'string' ? shop.category : shop.category?.name;
  const location = [distance, shop.address].filter(Boolean).join(' · ');

  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/shop/${shop._id}`)}
      className={`rounded-[20px] border border-slate-200 bg-white p-2 active:opacity-80 ${compact ? 'w-[196px]' : 'flex-row gap-3'}`}>
      <View className={`rounded-2xl overflow-hidden bg-amber-50 items-center justify-center ${compact ? 'h-[106px]' : 'min-h-[122px] w-1/3'}`}>
        {image && failed !== image ? (
          <Image source={{ uri: image }} style={{ position: 'absolute', width: '100%', height: '100%' }}
            contentFit="cover" cachePolicy="memory-disk" transition={160} onError={() => setFailed(image)} />
        ) : <Store size={42} color="#b45309" />}
        <View className="absolute right-1 bottom-1 rounded-full bg-amber-400 border-2 border-white w-9 h-9 items-center justify-center">
          <ArrowUpRight size={18} color="#0f172a" />
        </View>
      </View>
      <View className={compact ? 'px-1 pt-3 pb-2' : 'flex-1 py-2 pr-1'}>
        <ShopStatus shop={shop} />
        <Text className="text-[17px] leading-[21px] text-slate-900 font-extrabold tracking-tight mt-1.5" numberOfLines={2}>{shop.name}</Text>
        {!!category && !/^[a-f\d]{24}$/i.test(category) && <Text className="text-xs text-slate-500 mt-1" numberOfLines={1}>{category}</Text>}
        {!compact && !!location && (
          <View className="flex-row mt-auto pt-2 items-center gap-1">
            <MapPin size={14} color="#64748b" />
            <Text className="flex-1 text-xs text-slate-500" numberOfLines={1}>{location}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}
