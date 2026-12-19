import { useEffect, useState } from 'react';
import { useDestination } from './useDestination';
import { parsePin } from '../utils/deliveryMap';
import * as Location from 'expo-location';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/api/api';
import type { Destination } from './useDestination';
import { useAuth } from '../context/AuthContext';

export function usePicker(onClose: () => void, saveByDefault = false, shopId?: string | null) {
    const client = useQueryClient();
    const { user } = useAuth();
    const { destination, choose } = useDestination();
    const [area, editArea] = useState('');
    const [results, setResults] = useState<Destination[]>([]);
    const [pin, setPin] = useState<Destination | null>(null);
    const [zoom, setZoom] = useState(16);
    const [manual, setAddress] = useState<string | null>(null);
    const [suggest, setSuggest] = useState(false);
    const [lookup, setLookup] = useState<{ pin: Destination; shopId?: string | null; area: string | null; inRange: boolean | null } | null>(null);
    const current = pin && lookup?.pin === pin && lookup.shopId === shopId ? lookup : null;
    const detecting = !!pin && zoom >= 15 && !current;
    const address = manual ?? pin?.address ?? current?.area ?? '';
    const [name, setName] = useState('Home');
    const [save, setSave] = useState(saveByDefault);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const { data: saved = [] } = useQuery({
        queryKey: ['saved-locations', user?._id],
        enabled: !!user, staleTime: 0,
        queryFn: async () => (await api.get('/api/user/locations')).data as (Destination & { name: string; _id: string })[],
    });

    // Keep pin previews transient, so a slow lookup cannot change a newer address.
    useEffect(() => {
        if (!pin || zoom < 15) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            const timeout = setTimeout(() => controller.abort(), 4500);
            try {
                const data = (await api.post('/api/search/places/reverse', { lat: pin.lat, lng: pin.lng, shopId },
                    { signal: controller.signal, timeout: 4500 })).data;
                if (!controller.signal.aborted) setLookup({ pin, shopId, area: data.area, inRange: data.inRange });
            } catch {
                if (active) setLookup({ pin, shopId, area: null, inRange: null });
            } finally { clearTimeout(timeout); }
        }, 420);
        let active = true;
        return () => { active = false; clearTimeout(timer); controller.abort(); };
    }, [pin, zoom, shopId]);

    function setArea(value: string) {
        editArea(value);
        setSuggest(true);
        setResults([]);
        setError('');
    }
    useEffect(() => {
        const q = area.trim();
        if (!suggest || pin || q.length < 3 || parsePin(q) || /@|\d{7}/.test(q)) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const rows = (await api.get('/api/search/places', { params: { q, local: 1 }, signal: controller.signal })).data;
                if (!controller.signal.aborted) setResults(rows);
            } catch { /* Explicit search and manual pin entry remain available. */ }
        }, 350);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [area, suggest, pin]);

    function select(place: Destination) {
        choose(place);
        onClose();
    }
    function start(place: Destination, level = 15) {
        setError('');
        setPin(place);
        setZoom(level);
        setAddress(null);
        setSuggest(false);
        setResults([]);
    }
    async function run(task: () => Promise<void>) {
        if (busy) return;
        setBusy(true);
        setError('');
        try { await task(); }
        catch (err: any) { setError(err.response?.data?.message || err.message); }
        finally { setBusy(false); }
    }
    // Keep nearby area shortcuts when map search is offline. A shop is only
    // a starting point for the map, never the recipient's confirmed address.
    const shops = client.getQueryData<{ address?: string; location?: { coordinates?: number[] } }[]>(['shops', destination?.lat, destination?.lng]);
    const areas = (Array.isArray(shops) ? shops : []).flatMap(shop => {
        const [lng, lat] = shop.location?.coordinates || [];
        return shop.address && Number.isFinite(lat) && Number.isFinite(lng)
            ? [{ lat, lng, label: shop.address.split(',').slice(-2).join(',').trim() }] : [];
    }).filter((place, i, rows) => i === rows.findIndex(row => row.label === place.label)).slice(0, 5);

    function search() {
        setSuggest(false);
        const point = parsePin(area);
        if (point) return start({ ...point, label: 'Map pin' }, 17);
        setResults([]);
        return run(async () => {
            const rows = (await api.get('/api/search/places', { params: { q: area.trim() } })).data;
            setResults(rows);
            if (!rows.length) setError('No matching area. Try another name or choose on the map.');
        });
    }
    function gps() {
        return run(async () => {
            const permission = await Location.requestForegroundPermissionsAsync();
            if (!permission.granted) throw new Error('GPS permission denied. Search for an area instead.');
            const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const point = { lat: coords.latitude, lng: coords.longitude };
            start({ ...point, label: 'Current location' }, 17);
        });
    }
    function confirm() {
        if (!pin || zoom < 15) return;
        const label = name.trim();
        const text = address.trim();
        if (!text && pin.label !== 'Current location') return setError('Enter a house, road or landmark for delivery.');
        if (save && !label) return setError('Enter an address label.');
        return run(async () => {
            const { lat, lng } = pin;
            const next = { lat, lng, address: text, label: text || pin.label };
            if (user && save) {
                const { data } = await api.post('/api/user/locations', { lat, lng, address: text, name: label });
                void client.invalidateQueries({ queryKey: ['saved-locations'] });
                select({ ...next, label, savedId: data.savedLocations.at(-1)?._id });
            } else select(next);
        });
    }
    function map() {
        start(destination || { lat: 26.75, lng: 92.1, label: 'Map pin' }, destination ? 17 : 9);
    }
    const coverage = current?.inRange == null ? '' : current.inRange
        ? shopId ? 'Within this store’s delivery range' : 'Within delivery range'
        : shopId ? 'Outside this store’s delivery range' : 'No stores in range here';
    const hint = zoom < 15 ? 'Zoom in to choose an entrance' : detecting ? 'Finding nearby address…'
        : current?.area ? 'Approximate area · ' + current.area : 'Area unavailable · Enter the address below';
    return { hint, coverage, destination, saved, areas, select, area, setArea, results, search, pin, setPin, zoom, setZoom,
        map, gps, start, name, setName, address, setAddress, save, setSave, confirm, busy, error, user };
}
