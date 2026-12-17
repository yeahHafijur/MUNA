import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';

export function useMarketAccountGuard() {
    const { user } = useAuth();
    const account = useRef(user?._id),
        mounted = useRef(true);
    account.current = user?._id;
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    return useCallback(
        (id: string) => mounted.current && account.current === id,
        [],
    );
}

export function useMarketForeground() {
    const [focused, setFocused] = useState(false),
        [active, setActive] = useState(AppState.currentState === 'active');
    useFocusEffect(
        useCallback(() => {
            setFocused(true);
            return () => setFocused(false);
        }, []),
    );
    useEffect(() => {
        const listener = AppState.addEventListener('change', (state) =>
            setActive(state === 'active'),
        );
        return () => listener.remove();
    }, []);
    return focused && active;
}
export interface MarketPoint {
    lat: number;
    lng: number;
}
export function useNativeMarketLocation() {
    const client = useQueryClient();
    const [location, setLocation] = useState<MarketPoint | null>(
        () => client.getQueryData<MarketPoint>(['market-location']) || null,
    );
    const [loading, setLoading] = useState(false),
        [error, setError] = useState('');
    const sequence = useRef(0);
    const locate = useCallback(async () => {
        const generation = ++sequence.current;
        setLoading(true);
        setError('');
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            const permission =
                await Location.requestForegroundPermissionsAsync();
            if (permission.status !== 'granted')
                throw new Error('Location permission was denied');
            const point = await Promise.race([
                Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.Balanced,
                }),
                new Promise<never>((_, reject) => {
                    timer = setTimeout(
                        () =>
                            reject(
                                new Error('Location timed out. Please retry.'),
                            ),
                        20000,
                    );
                }),
            ]);
            if (generation !== sequence.current) return;
            const value = {
                lat: point.coords.latitude,
                lng: point.coords.longitude,
            };
            setLocation(value);
            client.setQueryData(['market-location'], value);
        } catch (error) {
            if (generation === sequence.current)
                setError(
                    error instanceof Error
                        ? error.message
                        : 'Could not get your location',
                );
        } finally {
            if (timer) clearTimeout(timer);
            if (generation === sequence.current) setLoading(false);
        }
    }, [client]);
    useEffect(() => {
        let alive = true;
        if (!client.getQueryData(['market-location']))
            Location.getForegroundPermissionsAsync()
                .then((permission) => {
                    if (alive && permission.granted) void locate();
                })
                .catch(() => {});
        return () => {
            alive = false;
            sequence.current++;
        };
    }, [client, locate]);
    return { location, loading, error, locate };
}
