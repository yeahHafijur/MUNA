const { coordinates } = require('../utils/delivery');
const { escapeSearch } = require('../utils/marketplace');
const indiaPlaces = require('../utils/indiaPlaces');
const Shop = require('../models/Shop');

const cache = new Map();
let nextRequest = 0;

async function shopLandmarks(query) {
    const terms = query.split(/[\s,]+/).filter(word => word && !/^india$/i.test(word));
    if (!terms.length || terms.length > 8 || !terms.some(word => word.length >= 3)) return [];
    const shops = await Shop.find({
        isActive: true, archivedAt: null,
        $and: terms.map(word => ({ address: new RegExp(escapeSearch(word), 'i') })),
    }).select('name address location').limit(5).maxTimeMS(1000).lean();
    return shops.flatMap(shop => {
        const [lng, lat] = shop.location?.coordinates || [];
        const point = coordinates(lat, lng);
        return point ? [{ ...point, label: shop.address + ' · Near ' + shop.name + ' (adjust pin)' }] : [];
    });
}

// Only forward an explicit public area search when no local matches exist.
async function externalPlaces(q) {
    if (Date.now() < nextRequest) return null;
    nextRequest = Date.now() + 1100;
    const url = new URL(process.env.PLACE_SEARCH_URL || 'https://nominatim.openstreetmap.org/search');
    url.search = new URLSearchParams({ q, countrycodes: 'in', format: 'jsonv2', limit: '5' });
    const response = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': 'MUNA-Delivery/1.0 (+https://www.munahut.in)', 'Accept-Language': 'en' },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return (await response.json()).flatMap(item => {
        const point = coordinates(item.lat, item.lon);
        return point && typeof item.display_name === 'string' ? [{ ...point, label: item.display_name }] : [];
    });
}

module.exports = async function placeSearch(req, res) {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().replace(/\s+/g, ' ') : '';
    if (q.length < 3 || q.length > 100 || /@|\d{7}/.test(q) || !/[\p{L}\d]/u.test(q))
        return res.status(400).json({ message: 'Search by village, town or PIN code.' });
    const localOnly = req.query.local === '1';
    const key = (localOnly ? 'local:' : 'all:') + q.toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return res.json(hit.rows);

    const [directory, shops] = await Promise.allSettled([indiaPlaces(q), shopLandmarks(q)]);
    const places = directory.value || [];
    const landmarks = shops.value || [];
    // Include a real local landmark even if the name has many matches elsewhere.
    const rows = [...places.slice(0, 3), ...landmarks, ...places.slice(3)].slice(0, 5);
    if (!rows.length && !localOnly) {
        try {
            const remote = await externalPlaces(q);
            if (!remote) return res.status(429).json({ message: 'Please wait a moment before searching again.' });
            rows.push(...remote.slice(0, 5));
        } catch (error) {
            console.warn('[Place search] External lookup failed:', error.name, error.cause?.code || error.status || '');
            if (directory.status === 'rejected' && shops.status === 'rejected')
                return res.status(503).json({ message: 'Area search unavailable. Choose a map pin or enter coordinates.' });
            return res.json([]);
        }
    }
    if (cache.size >= 500) cache.delete(cache.keys().next().value);
    cache.set(key, { rows, until: Date.now() + (landmarks.length ? 60000 : 86400000) });
    return res.json(rows);
};

const { calculateDeliveryQuote } = require('../utils/delivery');

async function inRange(point, shopId) {
    if (shopId) {
        const shop = await Shop.findById(shopId).select('location deliverySettings isActive archivedAt').lean();
        if (!shop) return false;
        try {
            calculateDeliveryQuote(shop, point.lat, point.lng);
            return true;
        } catch (error) {
            if (error.statusCode === 400) return false;
            throw error;
        }
    }
    const [match] = await Shop.aggregate([
        { $geoNear: {
            near: { type: 'Point', coordinates: [point.lng, point.lat] },
            distanceField: 'km', distanceMultiplier: 0.001, spherical: true,
            query: { isActive: true, archivedAt: null },
        } },
        { $match: { $expr: { $lte: ['$km', { $ifNull: ['$deliverySettings.maxRange', 5] }] } } },
        { $limit: 1 }, { $project: { _id: 1 } },
    ]).option({ maxTimeMS: 1200 });
    return !!match;
}

// Coordinates stay in the POST body and are never forwarded to a geocoding service.
module.exports.reverse = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { lat, lng, shopId } = req.body || {};
    const point = coordinates(lat, lng);
    if (!point || (shopId != null && (typeof shopId !== 'string' || !/^[a-f0-9]{24}$/i.test(shopId))))
        return res.status(400).json({ message: 'Invalid delivery pin or shop.' });
    const [area, nearby, coverage] = await Promise.allSettled([
        indiaPlaces.nearest(point),
        Shop.findOne({ isActive: true, archivedAt: null, 'location.coordinates': {
            $near: { $geometry: { type: 'Point', coordinates: [point.lng, point.lat] }, $maxDistance: 250 },
        } }).select('address name').maxTimeMS(1000).lean(),
        inRange(point, shopId),
    ]);
    const shop = nearby.value;
    res.json({
        area: shop?.address ? 'Near ' + shop.name + ', ' + shop.address : area.value || null,
        inRange: coverage.value ?? null,
    });
};
