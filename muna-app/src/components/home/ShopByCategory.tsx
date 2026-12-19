import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { usePreferences } from '@/hooks/usePreferences';
import CategoryGrid, { type ShopCategory } from './CategoryGrid';

interface ShopByCategoryProps {
  categoryList: ShopCategory[];
  activeCategory?: string;
  setShowAllCategories: (show: boolean) => void;
  userLocation?: { lat: number; lng: number } | null;
}

function ShopByCategory({ categoryList, activeCategory, setShowAllCategories, userLocation }: ShopByCategoryProps) {
  const { t } = usePreferences();
  const router = useRouter();
  function select(name: string) {
    router.push({
      pathname: '/all-stores',
      params: {
        ...(name === 'All' ? {} : { category: name }),
        ...(userLocation ? { lat: userLocation.lat, lng: userLocation.lng } : {}),
      },
    });
  }
  return (
    <View className="bg-white px-4 pt-3 pb-5 mb-2">
      <View className="flex-row items-center justify-between gap-2 mb-3">
        <Text className="text-base font-extrabold tracking-tight text-slate-900">{t('Shop by Category')}</Text>
        <Pressable accessibilityRole="button" className="flex-row items-center gap-0.5 py-3" onPress={() => setShowAllCategories(true)}>
          <Text className="text-xs font-bold text-emerald-800">{t('View All')}</Text>
          <ChevronRight size={15} color="#065f46" />
        </Pressable>
      </View>
      <CategoryGrid categoryList={categoryList} activeCategory={activeCategory} onSelect={select} />
    </View>
  );
}

export default memo(ShopByCategory);
