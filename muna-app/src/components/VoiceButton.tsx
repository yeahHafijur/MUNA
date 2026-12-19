import React from 'react';
import { Pressable } from 'react-native';
import { Mic, Square } from 'lucide-react-native';
import { usePreferences } from '@/hooks/usePreferences';
import type { useVoiceSearch } from '@/hooks/useVoiceSearch';

export default function VoiceButton({ voice }: { voice: ReturnType<typeof useVoiceSearch> }) {
  const { t } = usePreferences();
  return (
    <Pressable accessibilityLabel={t(voice.listening ? 'Stop listening' : 'Voice search')}
      accessibilityRole="button" onPress={voice.toggle} hitSlop={2}
      className={`h-10 w-10 items-center justify-center rounded-xl ${voice.listening ? 'bg-emerald-800' : 'bg-emerald-50'}`}>
      {voice.listening ? <Square size={16} color="white" fill="white" /> : <Mic size={20} color="#065f46" />}
    </Pressable>
  );
}
