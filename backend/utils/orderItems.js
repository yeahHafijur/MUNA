const mongoose = require('mongoose');
const { toPaise } = require('./delivery');
const fail = (message) => {
    throw Object.assign(new Error(message), { statusCode: 400 });
};

const normalizeOrderItems = (items) => {
    if (!Array.isArray(items) || !items.length || items.length > 50)
        fail('An order must contain between 1 and 50 items');
    const normalized = new Map();
    for (const item of items) {
        if (
            !item ||
            typeof item.productId !== 'string' ||
            !mongoose.isObjectIdOrHexString(item.productId)
        )
            fail('Invalid product in cart');
        if (!['number', 'string'].includes(typeof item.quantity))
            fail('Invalid item quantity');
        const quantity = Number(item.quantity),
            id = item.productId.toLowerCase();
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50)
            fail('Each item quantity must be a whole number between 1 and 50');
        const combined = (normalized.get(id) || 0) + quantity;
        if (combined > 50)
            fail('A maximum of 50 units of one product is allowed');
        normalized.set(id, combined);
    }
    return normalized;
};

const priceOrderItems = (normalized, products, allowUnavailable = false) => {
    const productMap = new Map(
        products.map((product) => [String(product._id), product]),
    );
    let subtotal = 0,
        allAvailable = true;
    const items = [...normalized]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([productId, quantity]) => {
            const product = productMap.get(productId),
                available = !!product && product.inStock === true;
            if (!available) allAvailable = false;
            if (!product)
                return {
                    productId,
                    quantity,
                    available: false,
                    name: 'Item unavailable',
                    price: null,
                };
            const price = toPaise(product.price);
            subtotal += price * quantity;
            return {
                productId,
                quantity,
                name: product.name,
                price: price / 100,
                image: product.image || '',
                available,
            };
        });
    if (!allAvailable && !allowUnavailable)
        fail('One or more items are unavailable. Please refresh your cart.');
    if (!Number.isSafeInteger(subtotal)) fail('Order total is too large');
    return { items, subtotal, allAvailable };
};
module.exports = { normalizeOrderItems, priceOrderItems };
