import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { usePreferences } from '@/hooks/usePreferences';
import { useVoiceSearch } from '@/hooks/useVoiceSearch';
import VoiceButton from '@/components/VoiceButton';

export default function GlobalSearchBar() {
  const router = useRouter();
  const { t } = usePreferences();
  const voice = useVoiceSearch(q => router.push({ pathname: '/search', params: { q } }));
  return <View className="px-4 pt-2">
    <View className="flex-row items-center bg-white border border-slate-200 shadow-sm rounded-2xl pr-1">
      <Pressable onPress={() => { voice.cancel(); router.push('/search'); }} className="flex-1 flex-row items-center gap-3 p-3.5">
        <Search size={19} color="#475569" />
        <Text accessibilityLiveRegion="polite" numberOfLines={1} className="text-sm text-slate-600 flex-1">
          {voice.listening ? voice.status : t('Search products, shops…')}
        </Text>
      </Pressable>
      <VoiceButton voice={voice} />
    </View>
    {!voice.listening && !!voice.status && <Text accessibilityLiveRegion="polite" className="text-xs text-slate-700 pt-2">{voice.status}</Text>}
  </View>;
}
