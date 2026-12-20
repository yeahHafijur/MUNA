import type { topBanners } from '@/utils/banners';
import { getImageUrl } from '@/utils/format';
import { Linking, Alert } from 'react-native';
import type { Href } from 'expo-router';
import { useFocusEffect, useRouter } from 'expo-router';
import { usePreferences } from '../../hooks/usePreferences';
import React, { memo, useState, useCallback, useRef } from 'react';
import { ScrollView, Text, View, Pressable, AppState, Dimensions, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { Image } from 'expo-image';

const { width } = Dimensions.get('window');
const BANNER_WIDTH = width - 32; // 16px padding on each side
const BANNER_HEIGHT = BANNER_WIDTH / 2;
const campaigns = [
  { category: 'Grocery', lines: 'Everyday\nessentials', image: require('../../../assets/images/muna-grocery.jpg') },
  { category: 'Restaurant', lines: 'Dinner\nis served', image: require('../../../assets/images/muna-restaurant.jpg') },
  { category: 'Bakery', lines: 'Tea time\ntreats', image: require('../../../assets/images/muna-bakery.jpg') },
];

type Slides = ReturnType<typeof topBanners>;

function PromoBanners({ banners, version }: { banners: Slides; version: number }) {
  const [failed, setFailed] = useState<Record<string, number>>({});
  const slides = banners.filter(b => failed[b.image] !== version);
  return <Carousel key={JSON.stringify(slides.map(b => b.id))} slides={slides}
    onFailure={image => setFailed(prev => ({ ...prev, [image]: version }))} />;
}

function Carousel({ slides, onFailure }: { slides: Slides; onFailure: (image: string) => void }) {
  const count = slides.length || campaigns.length;
  const { t } = usePreferences();
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);

  const rail = useRef<ScrollView>(null);
  const current = useRef(0);
  const [dragging, setDragging] = useState(false);
  useFocusEffect(useCallback(() => {
    if (dragging || count < 2) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const next = (current.current + 1) % count;
      rail.current?.scrollTo({ x: next * (BANNER_WIDTH + 14), animated: true });
    }, 3000);
    return () => clearInterval(timer);
  }, [dragging, count]));

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollPosition = event.nativeEvent.contentOffset.x;
    // Calculate current index (width + gap = BANNER_WIDTH + 14)
    const index = Math.max(0, Math.min(count - 1, Math.round(scrollPosition / (BANNER_WIDTH + 14))));
    current.current = index;
    setActiveIndex(index);
  };

  return (
    <View className="px-4 pt-3 pb-1">
      <ScrollView
        ref={rail}
        onTouchStart={() => setDragging(true)}
        onTouchEnd={() => setDragging(false)}
        onTouchCancel={() => setDragging(false)}
        onScrollBeginDrag={() => setDragging(true)}
        onScrollEndDrag={() => setDragging(false)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 14 }}
        snapToInterval={BANNER_WIDTH + 14} // width + gap
        decelerationRate="fast"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {slides.length ? slides.map(({ id, image, link }, i) => {
          const style = { width: BANNER_WIDTH, height: BANNER_WIDTH / 2.25 };
          const picture = <Image source={{ uri: getImageUrl(image) || undefined }} accessibilityLabel={`Promotion ${i + 1}`}
            onError={() => onFailure(image)} style={{ ...style, borderRadius: 20, backgroundColor: '#fffbeb' }} contentFit="contain" />;
          if (!link) return <View key={id} style={style}>{picture}</View>;
          return <Pressable key={id} accessibilityRole="link" style={style} onPress={() => {
            if (link.startsWith('/')) router.push(link as Href);
            else Linking.openURL(link).catch(() => Alert.alert('Unable to open link'));
          }}>{picture}</Pressable>;
        }) : campaigns.map(({ category, lines, image }) => {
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
      {count > 1 && (
        <View className="flex-row items-center justify-center gap-1.5 mt-3">
          {(slides.length ? slides : campaigns).map((_, i) => (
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
