import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { useEffect } from 'react';
import * as Location from 'expo-location';
import { useAuth } from '@/context/AuthContext';

export type Destination = {
    lat: number; lng: number; label: string; address?: string; savedId?: string;
};

export function useDestination(autoLocate = false) {
    const { user, isLoading } = useAuth();
    const client = useQueryClient();
    const key = 'muna.destination.' + (user?._id || 'guest');
    const queryKey = ['destination', key];
    const query = useQuery<Destination | null>({
        queryKey, enabled: !isLoading, staleTime: Infinity, gcTime: Infinity, networkMode: 'always',
        queryFn: async () => {
            try {
                const value = JSON.parse(await SecureStore.getItemAsync(key) || 'null');
                return value && Number.isFinite(value.lat) && Number.isFinite(value.lng) &&
                    Math.abs(value.lat) <= 90 && Math.abs(value.lng) <= 180 ? value : null;
            } catch { return null; }
        },
    });
    useEffect(() => {
        if (!autoLocate || query.data !== null || isLoading) return;
        let active = true;
        async function locate() {
            const permission = await Location.getForegroundPermissionsAsync();
            if (!active || !permission.granted) return;
            const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            if (active) client.setQueryData<Destination | null>(['destination', key], current =>
                current || { lat: coords.latitude, lng: coords.longitude, label: 'Current location' });
        }
        locate().catch(() => {});
        return () => { active = false; };
    }, [autoLocate, query.data, isLoading, client, key]);
    function clear() {
        client.setQueryData(queryKey, null);
        void SecureStore.deleteItemAsync(key).catch(() => {});
    }
    function choose(value: Destination) {
        if (!Number.isFinite(value.lat) || !Number.isFinite(value.lng) ||
            Math.abs(value.lat) > 90 || Math.abs(value.lng) > 180) return;
        void client.cancelQueries({ queryKey });
        client.setQueryData(queryKey, value);
        void SecureStore.setItemAsync(key, JSON.stringify(value)).catch(() => {});
    }
    return { destination: query.data, ready: !isLoading && !query.isPending, choose, clear };
}
