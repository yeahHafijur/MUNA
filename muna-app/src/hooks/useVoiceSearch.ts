import { useCallback, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { usePreferences } from './usePreferences';

const errors: Record<string, string> = {
  'not-allowed': 'Allow microphone access in settings, then try again.',
  'audio-capture': 'Check your microphone and try again.',
  network: 'Check your connection and try again.',
  'no-speech': 'No speech detected. Tap the mic to retry.',
  'speech-timeout': 'No speech detected. Tap the mic to retry.',
  'language-not-supported': 'Voice search is unavailable in this language.',
};

export function useVoiceSearch(onSearch: (q: string) => void) {
  const { t, locale } = usePreferences();
  const [status, setStatus] = useState('');
  const [listening, setListening] = useState(false);
  const session = useRef<{ cancel(): void; stop(): void } | null>(null);

  const cancel = useCallback(() => {
    session.current?.cancel();
    setStatus('');
    setListening(false);
  }, []);
  useFocusEffect(useCallback(() => cancel, [cancel]));

  async function toggle() {
    if (session.current) return session.current.stop();
    Keyboard.dismiss();
    setListening(true);
    setStatus(t('Listening…'));

    const subscriptions: { remove(): void }[] = [];
    let timeout: ReturnType<typeof setTimeout>;
    let abort: (() => void) | undefined;
    let preview = '';
    function finish(error?: string) {
      if (session.current !== active) return;
      session.current = null;
      clearTimeout(timeout);
      subscriptions.forEach(item => item.remove());
      setListening(false);
      if (error === 'aborted') return setStatus('');
      if (preview && (!error || error === 'no-speech' || error === 'speech-timeout')) {
        setStatus('');
        onSearch(preview);
      } else {
        setStatus(t(errors[error || 'no-speech'] || 'Use your keyboard mic or type to search.'));
      }
    }
    function expire() {
      finish();
      abort?.();
    }
    const active = {
      cancel() {
        finish('aborted');
        abort?.();
      },
      stop() { active.cancel(); }, // Cancel if permission is still pending.
    };
    session.current = active;
    try {
      // Keep typed search usable on clients built without the native recognizer.
      const { ExpoSpeechRecognitionModule: voice } = require('expo-speech-recognition') as typeof import('expo-speech-recognition');
      if (!voice.isRecognitionAvailable()) return finish('unsupported');
      const permission = await voice.requestPermissionsAsync();
      if (session.current !== active) return;
      if (!permission.granted) return finish('not-allowed');

      subscriptions.push(voice.addListener('result', event => {
        const text = event.results[0]?.transcript.replace(/\s+/g, ' ').trim()
          .replace(/[.,!?।。]+$/u, '').trim().slice(0, 100);
        if (text) {
          preview = text;
          setStatus(text);
        }
        if (event.isFinal) finish();
      }));
      subscriptions.push(voice.addListener('error', event => finish(event.error)));
      subscriptions.push(voice.addListener('end', () => finish()));
      abort = () => voice.abort();
      active.stop = () => {
        clearTimeout(timeout);
        timeout = setTimeout(expire, 2500);
        try { voice.stop(); } catch { expire(); }
      };
      timeout = setTimeout(expire, 20000);
      voice.start({ lang: locale, interimResults: true, continuous: false });
    } catch {
      finish('unsupported');
    }
  }
  return { toggle, cancel, listening, status };
}
