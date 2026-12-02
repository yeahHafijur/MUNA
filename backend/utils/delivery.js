const { getDistanceFromLatLonInKm } = require('./geo');

const fail = (message) => {
    const error = new Error(message);
    error.statusCode = 400;
    throw error;
};

const coordinates = (lat, lng) => {
    const valid = value => (typeof value === 'number' || typeof value === 'string') && String(value).trim() !== '';
    if (!valid(lat) || !valid(lng)) return null;
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    return { lat: latitude, lng: longitude };
};

const toPaise = (value) => {
    const amount = Number(value);
    const paise = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(paise)) fail('Invalid price or delivery charge');
    return paise;
};

const calculateDeliveryQuote = (shop, lat, lng) => {
    const customer = coordinates(lat, lng);
    const point = shop.location?.coordinates;
    const store = point?.length === 2 ? coordinates(point[1], point[0]) : null;
    if (!customer) fail('A valid delivery location is required');
    if (!store) fail('This shop has no valid delivery location. Please contact the store.');
    if (shop.isActive === false || shop.archivedAt) fail('This shop is not accepting orders');

    const settings = shop.deliverySettings || {};
    const maxRange = Number(settings.maxRange ?? 5);
    const minimumDistance = Number(settings.minimumDistance ?? 1);
    if (!Number.isFinite(maxRange) || maxRange <= 0 || !Number.isFinite(minimumDistance) || minimumDistance < 0) fail('Invalid shop delivery settings');

    const distance = getDistanceFromLatLonInKm(store.lat, store.lng, customer.lat, customer.lng);
    if (distance > maxRange) fail(`This address is ${distance.toFixed(1)} km away. Delivery is available within ${maxRange} km.`);
    const extraKm = Math.max(0, Math.ceil(distance - minimumDistance));
    const deliveryFee = (toPaise(settings.minimumCharge ?? 0) + extraKm * toPaise(settings.chargePerKm ?? 0)) / 100;
    return { distance, deliveryFee, location: customer };
};

module.exports = { coordinates, toPaise, calculateDeliveryQuote };
