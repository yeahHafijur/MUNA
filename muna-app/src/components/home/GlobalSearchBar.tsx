import React, { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Mic, Search, Square } from 'lucide-react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { usePreferences } from '@/hooks/usePreferences';

export default function GlobalSearchBar() {
  const router = useRouter();
  const { t, locale } = usePreferences();
  const [listening, setListening] = useState(false);
  const [failed, setFailed] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useFocusEffect(useCallback(() => () => stop.current?.(), []));

  async function listen() {
    if (stop.current) return stop.current();
    setFailed(false);
    setListening(true);
    const subscriptions: { remove(): void }[] = [];
    let abort: (() => void) | undefined;
    function finish() {
      if (stop.current !== finish) return;
      stop.current = null;
      subscriptions.forEach(item => item.remove());
      setListening(false);
      abort?.();
    }
    stop.current = finish;
    try {
      // Lazy loading keeps typed search available in older development clients.
      const { ExpoSpeechRecognitionModule: voice } = require('expo-speech-recognition') as typeof import('expo-speech-recognition');
      const permission = await voice.requestPermissionsAsync();
      if (stop.current !== finish) return;
      if (!permission.granted || !voice.isRecognitionAvailable()) throw new Error();
      subscriptions.push(voice.addListener('result', event => {
        const q = event.results[0]?.transcript.trim().slice(0, 100);
        if (!q || !event.isFinal || stop.current !== finish) return;
        finish();
        router.push({ pathname: '/search', params: { q } });
      }), voice.addListener('error', () => {
        setFailed(true);
        finish();
      }), voice.addListener('end', () => {
        abort = undefined;
        finish();
      }));
      abort = () => voice.abort();
      voice.start({ lang: locale, interimResults: false, continuous: false });
    } catch {
      if (stop.current === finish) {
        setFailed(true);
        finish();
      }
    }
  }

  return <View className="px-4 pt-2">
    <View className="flex-row items-center bg-white border border-slate-200 shadow-sm rounded-2xl">
      <Pressable onPress={() => router.push('/search')} className="flex-1 flex-row items-center gap-3 p-3.5">
        <Search size={19} color="#475569"/>
        <Text className="text-sm text-slate-600 flex-1">{t(listening ? 'Listening…' : 'Search products, shops…')}</Text>
      </Pressable>
      <Pressable accessibilityLabel={t('Voice search')} accessibilityRole="button" onPress={listen} className="px-4 py-3 border-l border-slate-200">
        {listening ? <Square size={20} color="#065f46"/> : <Mic size={20} color="#065f46"/>}
      </Pressable>
    </View>
    {failed && <Text className="text-xs text-slate-600 pt-1">{t('Voice unavailable. Try typing.')}</Text>}
  </View>;
}
