import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useDestination } from './useDestination';
import { parsePin } from '../utils/deliveryMap';
import { accountGPS, fetchAccountJSON, newLocationId } from '../utils/accountWorkspace';
import { useAuth } from '../context/AuthContext';

export function usePicker(onClose) {
    const client = useQueryClient();
    const { user, updateUser } = useAuth();
    const { destination, choose } = useDestination();
    const [area, setArea] = useState('');
    const [results, setResults] = useState([]);
    const [pin, setPin] = useState(null);
    const [zoom, setZoom] = useState(16);
    const [address, setAddress] = useState('');
    const [name, setName] = useState('Home');
    const [save, setSave] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const saved = user?.savedLocations || [];

    function select(place) {
        choose(place);
        onClose(true);
    }
    function start(place, level = 15) {
        setError('');
        setPin(place);
        setZoom(level);
        setAddress(place.address || '');
        setResults([]);
    }
    async function run(task) {
        if (busy) return;
        setBusy(true);
        setError('');
        try { await task(); }
        catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    // Keep nearby area shortcuts when map search is offline. A shop is only
    // a starting point for the map, never the recipient's confirmed address.
    const shops = client.getQueryData(['shops', destination?.lat, destination?.lng]);
    const areas = (Array.isArray(shops) ? shops : []).flatMap(shop => {
        const [lng, lat] = shop.location?.coordinates || [];
        return shop.address && Number.isFinite(lat) && Number.isFinite(lng)
            ? [{ lat, lng, label: shop.address.split(',').slice(-2).join(',').trim() }] : [];
    }).filter((place, i, rows) => i === rows.findIndex(row => row.label === place.label)).slice(0, 5);

    function search() {
        const point = parsePin(area);
        if (point) return start({ ...point, label: 'Map pin' }, 17);
        setResults([]);
        return run(async () => {
            const rows = await fetchAccountJSON('/api/search/places?q=' + encodeURIComponent(area.trim()));
            setResults(rows);
            if (!rows.length) setError('No matching area. Try another name or choose on the map.');
        });
    }
    function gps() {
        return run(async () => {
            const point = await accountGPS();
            start({ ...point, label: 'Current location' }, 17);
        });
    }
    function confirm() {
        if (!pin) return;
        const label = name.trim();
        const text = address.trim();
        if (!text && pin.label !== 'Current location') return setError('Enter a house, road or landmark for delivery.');
        if (save && !label) return setError('Enter an address label.');
        return run(async () => {
            const { lat, lng } = pin;
            const next = { lat, lng, address: text, label: text || pin.label };
            if (user && save) {
                const locationId = newLocationId();
                const data = await fetchAccountJSON('/api/auth/save-location', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ lat, lng, address: text, name: label, locationId }),
                });
                if (!updateUser({ _id: user._id, savedLocations: data.savedLocations, locationsVersion: data.locationsVersion })) return;
                select({ ...next, label, savedId: locationId });
            } else select(next);
        });
    }
    function map() {
        start(destination || { lat: 26.75, lng: 92.1, label: 'Map pin' }, destination ? 17 : 9);
    }
    return { destination, saved, areas, select, area, setArea, results, search, pin, setPin, zoom, setZoom,
        map, gps, start, name, setName, address, setAddress, save, setSave, confirm, busy, error, user };
}
