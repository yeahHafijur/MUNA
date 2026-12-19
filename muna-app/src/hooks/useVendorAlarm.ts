import { useEffect } from 'react';
import { Audio } from 'expo-av';
import { useAuth } from '@/context/AuthContext';
import { useVendorOrders } from './useVendorOrders';
import { usePreferences } from './usePreferences';

export function useVendorAlarm() {
  const { user } = useAuth();
  const { sound, ready } = usePreferences();
  const { data: orders = [], isError } = useVendorOrders();
  const ringing = user?.role === 'vendor' && ready && sound && !isError &&
    orders.some(order => order.status === 'pending');

  useEffect(() => {
    if (!ringing) return;
    let stopped = false;
    let player: Audio.Sound | undefined;
    async function start() {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true, staysActiveInBackground: false,
        shouldDuckAndroid: true, playThroughEarpieceAndroid: false,
      });
      if (stopped) return;
      const result = await Audio.Sound.createAsync(
        require('../../assets/sounds/ringtone.wav'), { isLooping: true, volume: 1 }
      );
      if (stopped) return result.sound.unloadAsync();
      player = result.sound;
      await player.playAsync();
    }
    void start().catch(() => {});
    return () => {
      stopped = true;
      player?.unloadAsync().catch(() => {});
    };
  }, [ringing, user?._id]);
}
