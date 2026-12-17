import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { accountGPS, addressCoordinates } from '../utils/accountWorkspace';

export function useMarketLocation() {
    const client = useQueryClient();
    const [location, setLocation] = useState(
        () => client.getQueryData(['market-location']) || null,
    );
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState('');
    const request = useRef(null);
    const choose = useCallback(
        (value) => {
            const point = addressCoordinates(value?.lat, value?.lng);
            if (!point) return;
            request.current?.abort();
            setLocating(false);
            setError('');
            const next = {
                ...point,
                label: value.label || 'Selected location',
            };
            setLocation(next);
            client.setQueryData(['market-location'], next);
        },
        [client],
    );
    const locate = useCallback(async () => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        setLocating(true);
        setError('');
        try {
            const point = await accountGPS(controller.signal);
            choose({ ...point, label: 'Current location' });
        } catch (error) {
            if (error.name !== 'AbortError') setError(error.message);
        } finally {
            if (!controller.signal.aborted) setLocating(false);
        }
    }, [choose]);
    useEffect(() => {
        let active = true;
        if (
            !client.getQueryData(['market-location']) &&
            navigator.permissions?.query
        )
            navigator.permissions
                .query({ name: 'geolocation' })
                .then((permission) => {
                    if (active && permission.state === 'granted') void locate();
                })
                .catch(() => {});
        return () => {
            active = false;
            request.current?.abort();
        };
    }, [client, locate]);
    return { location, locate, choose, locating, error };
}

export function useMarketClock() {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(timer);
    }, []);
    return now;
}
