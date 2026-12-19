import React, { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { Milk, Pill, Store } from 'lucide-react-native';
import { usePreferences } from '@/hooks/usePreferences';
import { getImageUrl } from '@/utils/format';
import art from './categoryArt.json';

export type ShopCategory = { name: string; image?: string };

function artwork(name: string) {
  if (name === 'All') return art.all;
  if (/fertili[sz]er|seed/i.test(name)) return art.seed;
  if (/flower|plant/i.test(name)) return art.flower;
  if (/fruit|vegetable/i.test(name)) return art.produce;
  if (/meat|butcher|chicken/i.test(name)) return art.meat;
  if (/bakery|bread/i.test(name)) return art.bakery;
  if (/restaurant|food|cafe/i.test(name)) return art.restaurant;
  if (/grocery|kirana|daily market/i.test(name)) return art.grocery;
}

const labels: Record<string, string> = {
  All: 'All Shops',
  'Fertilizer And Seed': 'Seeds & Fertilizer',
  'Fruits & Vegetables': 'Fruit & Veg',
};

interface GridProps {
  categoryList: ShopCategory[];
  activeCategory?: string;
  onSelect: (name: string) => void;
  expanded?: boolean;
}

function CategoryTile({ category, selected, onSelect, expanded, wide }: {
  category: ShopCategory;
  selected: boolean;
  onSelect: GridProps['onSelect'];
  expanded?: boolean;
  wide: boolean;
}) {
  const { t, lowData } = usePreferences();
  const { name, image } = category;
  const illustration = artwork(name);
  const Icon = /pharm|medic/i.test(name) ? Pill : /dairy|milk/i.test(name) ? Milk : Store;
  const [failed, setFailed] = useState<string | undefined>();
  const uri = !lowData && image !== failed && (expanded || !illustration) ? getImageUrl(image) : null;
  const label = expanded ? name : labels[name] || name;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onSelect(name)}
      style={{ width: wide ? '12.5%' : '25%', paddingHorizontal: 5 }} className="items-center gap-2 active:opacity-70">
      <View className="w-full items-center justify-center rounded-[18px] overflow-hidden"
        style={{ height: wide ? 96 : 72, backgroundColor: illustration?.background || '#e6f2fb',
          borderWidth: selected && name !== 'All' ? 2 : 0, borderColor: '#047857' }}>
        {uri ? (
          <Image source={{ uri }} onError={() => setFailed(image)} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : illustration ? (
          <Svg viewBox="0 0 64 64" width="72%" height="76%">
            {illustration.paths.map(([fill, d]) => <Path key={d} fill={fill} d={d} />)}
          </Svg>
        ) : <Icon size={32} color="#256589" />}
      </View>
      <Text className={`text-xs font-bold text-center leading-4 ${selected ? 'text-emerald-800' : 'text-slate-800'}`}>
        {t(label)}
      </Text>
    </Pressable>
  );
}

export default function CategoryGrid({ categoryList, activeCategory, onSelect, expanded }: GridProps) {
  const { width } = useWindowDimensions();
  const all = categoryList.find(cat => cat.name === 'All');
  const visible = expanded ? categoryList : [
    ...categoryList.filter(cat => cat.name !== 'All').slice(0, all ? 7 : 8),
    ...(all ? [all] : []),
  ];
  return (
    <View className="flex-row flex-wrap gap-y-4 -mx-[5px]">
      {visible.map(category => (
        <CategoryTile key={category.name} category={category} expanded={expanded} wide={width >= 768}
          selected={activeCategory === category.name} onSelect={onSelect} />
      ))}
    </View>
  );
}
