import { useRouter } from 'expo-router';
import { getImageUrl } from '@/utils/format';
import { usePreferences } from '../../hooks/usePreferences';
import React, { memo, useState } from 'react';
import { ScrollView, Text, View, Pressable, Dimensions, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';

interface PromoBannersProps {
  banners?: any[];
}

const { width } = Dimensions.get('window');
const BANNER_WIDTH = width - 32; // 16px padding on each side
const BANNER_HEIGHT = BANNER_WIDTH / 2;
const campaigns = [
  { category: 'Grocery', lines: 'Everyday\nessentials', image: require('../../../assets/images/muna-grocery.jpg') },
  { category: 'Restaurant', lines: 'Dinner\nis served', image: require('../../../assets/images/muna-restaurant.jpg') },
  { category: 'Bakery', lines: 'Tea time\ntreats', image: require('../../../assets/images/muna-bakery.jpg') },
];

const PromoBanners: React.FC<PromoBannersProps> = ({ banners }) => {
  const { lowData, t } = usePreferences();
  const router = useRouter();
  const promos = banners || [];
  const local = lowData ? campaigns.slice(0, promos.length ? 0 : 1) : campaigns;
  const slides = [...promos, ...local];
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollPosition = event.nativeEvent.contentOffset.x;
    // Calculate current index (width + gap = BANNER_WIDTH + 14)
    const index = Math.round(scrollPosition / (BANNER_WIDTH + 14));
    setActiveIndex(index);
  };

  return (
    <View className="px-4 pt-5 pb-1">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3.5 pb-2"
        snapToInterval={BANNER_WIDTH + 14} // width + gap
        decelerationRate="fast"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {promos.map(b => (
            <Pressable
              key={b._id}
              onPress={() => {
                if (!b.link) return;
                const url = String(b.link).trim();
                const scheme = url.split('://')[0].toLowerCase();
                if (scheme === 'http' || scheme === 'https' || scheme === 'munaapp') {
                  Linking.openURL(url);
                }
              }}
              style={{ width: BANNER_WIDTH, height: BANNER_HEIGHT }}
              className="rounded-[20px] overflow-hidden shadow-sm relative bg-slate-100">
              <Image source={{ uri: getImageUrl(b.image, lowData, 480) || undefined }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            </Pressable>
        ))}
        {local.map(({ category, lines, image }) => {
          const dark = category === 'Restaurant';
          const color = dark ? '#fff7dc' : '#063d30';
          return (
            <Pressable key={category} accessibilityRole="button"
              onPress={() => router.push({ pathname: '/all-stores', params: { category } })}
              style={{ width: BANNER_WIDTH, height: BANNER_HEIGHT, borderRadius: 20, overflow: 'hidden',
                justifyContent: 'center', alignItems: 'flex-start', paddingLeft: BANNER_WIDTH * .05, gap: BANNER_WIDTH * .035 }}>
              <Image source={image} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} />
              <Text maxFontSizeMultiplier={1.1} style={{ color, fontSize: BANNER_WIDTH * .026, letterSpacing: 2, fontWeight: '900' }}>MUNA</Text>
              <Text maxFontSizeMultiplier={1.05} style={{ color, fontSize: BANNER_WIDTH * .064, lineHeight: BANNER_WIDTH * .07, fontWeight: '900' }}>{lines}</Text>
              <Text maxFontSizeMultiplier={1.15} style={{ backgroundColor: dark ? '#ffc047' : '#063d30', color: dark ? '#063d30' : 'white',
                paddingHorizontal: 12, paddingVertical: 6, borderRadius: 24, fontSize: BANNER_WIDTH * .03, fontWeight: '700' }}>
                {t(category)} →
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Scroll Indicators */}
      {slides.length > 1 && (
        <View className="flex-row items-center justify-center gap-1.5 mt-3.5">
          {slides.map((_, i) => (
            <View
              key={i}
              className={`rounded-full transition-all duration-300 ${
                activeIndex === i ? 'w-5 h-1.5 bg-amber-500' : 'w-1.5 h-1.5 bg-slate-300'
              }`}
            />
          ))}
        </View>
      )}
    </View>
  );
};

export default memo(PromoBanners);
