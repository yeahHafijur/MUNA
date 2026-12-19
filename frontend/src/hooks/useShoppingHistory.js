import { fetchAccountJSON } from '../utils/accountWorkspace';
import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';

function useHistoryIds() {
    const { user } = useAuth();
    const client = useQueryClient();
    const storage = 'muna.viewed.' + (user?._id || 'guest');
    const { data: ids } = useQuery({
        queryKey: ['viewed', storage], networkMode: 'always', staleTime: Infinity,
        queryFn: async () => {
            try {
                const raw = localStorage.getItem(storage);
                const list = JSON.parse(raw || '[]');
                return Array.isArray(list) ? list.filter(id => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id)).slice(0, 12) : [];
            } catch { return []; }
        },
    });
    function save(next) {
        client.setQueryData(['viewed', storage], next);
        try { localStorage.setItem(storage, JSON.stringify(next)); } catch { /* Session only */ }
    }
    return { ids, save, user };
}

export function useRecordView(id) {
    const { ids, save, user } = useHistoryIds();
    const recorded = useRef('');
    useEffect(() => {
        const view = (user?._id || 'guest') + ':' + id;
        if (!id || !ids || recorded.current === view) return;
        recorded.current = view;
        if (ids[0] !== id) save([id, ...ids.filter(item => item !== id)].slice(0, 12));
    }, [id, ids, save, user?._id]);
}

export function useSuggestions(location) {
    const { ids, save, user } = useHistoryIds();
    const signedIn = ['customer', 'vendor'].includes(user?.role || '');
    const { data } = useQuery({
        queryKey: ['suggestions', user?._id || 'guest', ids, location?.lat, location?.lng],
        enabled: !!ids && (signedIn || ids.length > 0), staleTime: 60000, retry: false,
        queryFn: async ({ signal }) => {
            const url = signedIn ? '/api/orders/suggestions' : '/api/products/recent';
            const payload = { recent: ids, lat: location?.lat, lng: location?.lng };
            return fetchAccountJSON(url, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload), signal,
            });
        },
    });
    return { frequent: data?.frequent || [], recent: data?.recent || [], clear: () => save([]) };
}
