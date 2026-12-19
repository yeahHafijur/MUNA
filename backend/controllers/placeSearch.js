const { coordinates } = require('../utils/delivery');

// Only explicit searches for public areas. Never forward saved addresses or GPS pins.
const cache = new Map();
let nextRequest = 0;
module.exports = async function placeSearch(req, res) {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().replace(/\s+/g, ' ') : '';
    if (q.length < 3 || q.length > 100 || /@|\d{7}/.test(q))
        return res.status(400).json({ message: 'Search by village, town or PIN code.' });
    const key = q.toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return res.json(hit.rows);
    if (Date.now() < nextRequest)
        return res.status(429).json({ message: 'Please wait a moment before searching again.' });
    nextRequest = Date.now() + 1100;
    try {
        const url = new URL(process.env.PLACE_SEARCH_URL || 'https://nominatim.openstreetmap.org/search');
        url.search = new URLSearchParams({ q, countrycodes: 'in', format: 'jsonv2', limit: '5' });
        const response = await fetch(url, {
            signal: AbortSignal.timeout(6500),
            headers: { 'User-Agent': 'MUNA-Delivery/1.0 (+https://www.munahut.in)', 'Accept-Language': 'en' },
        });
        if (!response.ok) throw new Error('Place search unavailable');
        const rows = (await response.json()).flatMap(item => {
            const point = coordinates(item.lat, item.lon);
            return point && typeof item.display_name === 'string' ? [{ ...point, label: item.display_name }] : [];
        });
        if (cache.size >= 500) cache.delete(cache.keys().next().value);
        cache.set(key, { rows, until: Date.now() + 86400000 });
        return res.json(rows);
    } catch {
        return res.status(503).json({ message: 'Area search unavailable. Choose a map pin or enter coordinates.' });
    }
};
