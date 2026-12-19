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

const PromoBanners = () => {
  const { t } = usePreferences();
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);

  const rail = useRef<ScrollView>(null);
  const current = useRef(0);
  const [dragging, setDragging] = useState(false);
  useFocusEffect(useCallback(() => {
    if (dragging) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const next = (current.current + 1) % campaigns.length;
      rail.current?.scrollTo({ x: next * (BANNER_WIDTH + 14), animated: true });
    }, 3000);
    return () => clearInterval(timer);
  }, [dragging]));

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollPosition = event.nativeEvent.contentOffset.x;
    // Calculate current index (width + gap = BANNER_WIDTH + 14)
    const index = Math.round(scrollPosition / (BANNER_WIDTH + 14));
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
        {campaigns.map(({ category, lines, image }) => {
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
      {campaigns.length > 1 && (
        <View className="flex-row items-center justify-center gap-1.5 mt-3">
          {campaigns.map((_, i) => (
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
