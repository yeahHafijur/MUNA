import Options from './Options';
import { usePreferences } from '../../hooks/usePreferences';
import React, { memo, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, Bell, MapPin } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import * as Notifications from 'expo-notifications';
import api from '@/api/api';

interface HomeHeaderProps {
  userLocation: { lat: number; lng: number; label?: string } | null;
  onPressLocation?: () => void;
}

const getWeatherData = (code: number, isDay: number, temp: number) => {
  const icon = code >= 95 ? '⛈️' : code >= 51 && code <= 67 ? '🌧️'
        : !isDay ? '🌙' : code === 2 || code === 3 ? '☁️' : '☀️';
  return { icon, temp: Math.round(temp) };
    };

const HomeHeader: React.FC<HomeHeaderProps> = ({ userLocation, onPressLocation }) => {
  const router = useRouter();
  const { t, lowData, ready } = usePreferences();
  const { user } = useAuth();

  const [weatherInfo, setWeatherInfo] = useState<{ icon: string; temp: number } | null>(null);

  const { data: unreadData } = useQuery({
    queryKey: ['unread-notifications', user?._id],
    queryFn: async () => (await api.get('/api/notifications/unread-count')).data,
    enabled: !!user,
    refetchInterval: 30000,
  });

  // Sync app icon badge with unread count
  useEffect(() => {
    if (unreadData?.count !== undefined) {
      Notifications.setBadgeCountAsync(unreadData.count);
    }
  }, [unreadData?.count]);

  useEffect(() => {
    if (ready && !lowData && userLocation?.lat && userLocation?.lng) {
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${userLocation.lat}&longitude=${userLocation.lng}&current_weather=true`)
        .then(r => r.json())
        .then(data => {
          if (data?.current_weather) {
            const { weathercode, is_day, temperature } = data.current_weather;
            const result = getWeatherData(weathercode, is_day, temperature);
            setWeatherInfo({ icon: result.icon, temp: result.temp });
          }
        })
        .catch(() => {});
    }
  }, [userLocation, ready, lowData]);

  const unreadCount = unreadData?.count || 0;

  return (
        <View className="bg-amber-400 px-4 py-4">
          <View className="flex-row items-center gap-2">
            <Pressable accessibilityLabel={t('Select location')} onPress={onPressLocation} className="flex-row items-center flex-1 gap-2.5">
              <View className="w-10 h-10 rounded-2xl bg-emerald-950 items-center justify-center">
                <MapPin size={21} color="#fcd34d" />
              </View>
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <Text className="text-[11px] leading-4 text-amber-950/75 font-semibold">{t('Delivering to')}</Text>
                  {weatherInfo && !lowData && <Text className="text-[11px] text-amber-950">{weatherInfo.icon} {weatherInfo.temp}°C</Text>}
                </View>
                <View className="flex-row items-center">
                  <Text numberOfLines={1} className="text-base leading-6 tracking-tight font-extrabold text-amber-950 shrink">{userLocation?.label || t('Select location')}</Text>
                  <ChevronDown size={16} color="#451a03"/>
                </View>
              </View>
            </Pressable>
            <Options />
            <Pressable accessibilityLabel="Notifications" onPress={() => router.push('/notifications' as any)}
              className="w-11 h-11 rounded-2xl bg-white/60 items-center justify-center">
              <Bell size={20} color="#451a03"/>
              {unreadCount > 0 && <Text className="absolute -top-1 right-0 bg-red-600 rounded-full text-xs text-white px-1">{unreadCount}</Text>}
            </Pressable>
          </View>
        </View>
      );
    };
    export default memo(HomeHeader);
