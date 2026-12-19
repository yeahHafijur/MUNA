import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useEffect } from 'react';
import { accountGPS, addressCoordinates } from '../utils/accountWorkspace';

export function useDestination(autoLocate = false) {
    const { user } = useAuth();
    const client = useQueryClient();
    const storage = 'muna.destination.' + (user?._id || 'guest');
    const queryKey = ['destination', storage];
    const { data } = useQuery({
        queryKey, enabled: false, gcTime: Infinity,
        initialData: () => {
            try {
                const stored = JSON.parse((user ? localStorage : sessionStorage).getItem(storage) || 'null');
                return stored && addressCoordinates(stored.lat, stored.lng) ? stored : null;
            } catch { return null; }
        },
    });
    useEffect(() => {
        if (!autoLocate || data || !navigator.permissions?.query) return;
        const controller = new AbortController();
        async function locate() {
            const permission = await navigator.permissions.query({ name: 'geolocation' });
            if (permission.state !== 'granted' || controller.signal.aborted) return;
            const point = await accountGPS(controller.signal);
            // A slow GPS fix must never replace a manual choice.
            if (!controller.signal.aborted)
                client.setQueryData(['destination', storage], current => current || { ...point, label: 'Current location' });
        }
        locate().catch(() => {});
        return () => controller.abort();
    }, [autoLocate, data, client, storage]);
    const saved = data?.savedId && user?.savedLocations?.find(item => item._id === data.savedId);
    const destination = saved
        ? { lat: saved.lat, lng: saved.lng, label: saved.name, address: saved.address, savedId: saved._id }
        : data?.savedId && Array.isArray(user?.savedLocations) ? null : data;
    const choose = value => {
        const pin = addressCoordinates(value.lat, value.lng);
        if (!pin) return;
        const next = { ...value, ...pin };
        client.setQueryData(queryKey, next);
        try {
            (user ? localStorage : sessionStorage).setItem(storage, JSON.stringify(value.savedId ? { ...pin, savedId: value.savedId, label: value.label } : next));
        } catch { /* In-memory selection still works. */ }
    };
    return { destination, choose };
}
