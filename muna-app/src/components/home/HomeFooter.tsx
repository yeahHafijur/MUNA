import React, { memo } from 'react';
import { Pressable, Text, View, Linking } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { UserRound, Package, Store, Heart, ShieldCheck, Settings, Star } from 'lucide-react-native';
import { usePreferences } from '../../hooks/usePreferences';

const links = [
  ['My Account', '/profile', UserRound],
  ['My Orders', '/orders', Package],
  ['Daily Market', '/daily-market', Store],
  ['Wishlist', '/wishlist', Heart],
  ['Privacy Policy', '/privacy-policy', ShieldCheck],
  ['Settings', '/settings', Settings],
] as const;

function HomeFooter() {
  const router = useRouter();
  const { t } = usePreferences();
  return (
    <View className="mt-4 rounded-t-[28px] overflow-hidden bg-amber-50">
      <View className="bg-amber-400 flex-row items-center gap-3 px-5 h-28">
        <View className="absolute right-0 bottom-0 h-full w-[46%]">
          <Svg width="100%" height="100%" viewBox="0 0 180 110" preserveAspectRatio="none">
            <Circle cx="117" cy="43" r="31" fill="#ffeb98" />
        <Path d="M0 100Q40 35 82 62T180 38V110H0Z" fill="#91b846" />
        <Path d="M38 110Q82 70 180 46V110Z" fill="#328557" />
        <Path d="M124 66V49H148V59Z" fill="#ffe6a4" />
        <Path d="M119 50L132 38H144L153 50Z M133 62V54H139V61Z" fill="#084b38" />
        <Path d="M0 88Q67 63 180 105V110H0Z" fill="#137556" />
        <Path d="M40 110Q104 70 180 68V110Z" fill="#064e3b" />
        <Path d="M66 110Q107 82 180 75M95 110Q135 87 180 85M132 110Q151 99 180 96" stroke="#339568" strokeWidth="3" fill="none" />
        <Path d="M48 30q5 -4 10 1q4 -6 10 -4M69 17q4 -3 7 1q4 -5 8 -4" stroke="#064e3b" strokeWidth="2" strokeLinecap="round" fill="none" />
          </Svg>
        </View>
        <Image source={require('../../../assets/images/icon.png')} style={{ width: 44, height: 44, borderRadius: 12 }} />
        <View>
          <Text className="text-2xl font-black tracking-tight text-emerald-950">MUNA</Text>
          <Text className="text-xs font-bold text-emerald-950">Made in Assam</Text>
        </View>
      </View>
      <View className="px-4 pt-5 pb-10">
        <View className="flex-row flex-wrap -mx-1">
          {links.map(([label, path, Icon]) => (
            <View key={path} className="w-1/2 p-1">
              <Pressable accessibilityRole="button" onPress={() => router.push(path)}
                className="flex-row items-center gap-2.5 min-h-12 px-3 py-2 rounded-2xl bg-white border border-amber-100 active:bg-amber-100">
                <Icon size={18} color="#047857" />
                <Text className="flex-1 text-[13px] font-bold text-emerald-950">{t(label)}</Text>
              </Pressable>
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=app.vercel.muna_opal.twa')}
          className="mt-4 flex-row items-center justify-between bg-emerald-950 rounded-2xl p-4 active:opacity-80">
          <View className="flex-1">
            <Text className="text-amber-300 font-extrabold text-base">Enjoying MUNA?</Text>
            <Text className="text-emerald-50 text-xs mt-1">Rate us on Google Play</Text>
          </View>
          <Star size={26} color="#fcd34d" fill="#fcd34d" />
        </Pressable>
        <Text className="text-center mt-5 text-xs text-emerald-900">© {new Date().getFullYear()} MUNA. All rights reserved.</Text>
      </View>
    </View>
  );
}

export default memo(HomeFooter);
