import React from 'react';
import { Modal, View, Text, ScrollView, Pressable } from 'react-native';
import { usePreferences } from '@/hooks/usePreferences';
import CategoryGrid, { type ShopCategory } from './CategoryGrid';

interface AllCategoriesModalProps {
  showAllCategories: boolean;
  setShowAllCategories: (show: boolean) => void;
  categoryList: ShopCategory[];
  activeCategory: string;
  setActiveCategory: (cat: string) => void;
}

export default function AllCategoriesModal({
  showAllCategories, setShowAllCategories, categoryList, activeCategory, setActiveCategory,
}: AllCategoriesModalProps) {
  const { t } = usePreferences();
  function select(name: string) {
    setActiveCategory(name);
    setShowAllCategories(false);
  }
  return (
    <Modal animationType="slide" transparent visible={showAllCategories} onRequestClose={() => setShowAllCategories(false)}>
      <View className="flex-1 bg-black/50 justify-end">
        <View className="bg-white rounded-t-3xl pt-2 pb-10 max-h-[85%]">
          <View className="items-center mb-4">
            <View className="w-12 h-1.5 bg-slate-200 rounded-full" />
          </View>
          <View className="flex-row items-center justify-between mb-5 px-4">
            <Text className="text-xl font-extrabold text-slate-900">{t('All categories')}</Text>
            <Pressable onPress={() => setShowAllCategories(false)} className="bg-slate-100 px-3 py-2 rounded-full">
              <Text className="text-slate-700 font-bold text-xs">{t('Close')}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}>
            <CategoryGrid expanded categoryList={categoryList} activeCategory={activeCategory} onSelect={select} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
