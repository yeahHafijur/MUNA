const Product = require('../models/Product');
const Order = require('../models/Order');
const { coordinates } = require('../utils/delivery');
const { getDistanceFromLatLonInKm } = require('../utils/geo');

// Count distinct purchases, not units. A single bulk order shouldn't dominate.
async function favorites(customerId) {
    const orders = await Order.find({ customerId, status: 'delivered' })
        .select('items.productId').sort({ createdAt: -1, _id: -1 }).limit(50).lean();
    const counts = new Map();
    for (const order of orders) {
        for (const id of new Set(order.items.map(item => String(item.productId)))) {
            counts.set(id, (counts.get(id) || 0) + 1);
        }
    }
    return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a)).slice(0, 48);
}

module.exports = async function recommendations(req, res) {
    res.set('Cache-Control', 'private, no-store');
    const { recent = [], lat, lng } = req.body || {};
    const point = coordinates(lat, lng);
    if (!Array.isArray(recent) || recent.length > 12 ||
        recent.some(id => typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) ||
        ((lat !== undefined || lng !== undefined) && !point)) {
        return res.status(400).json({ message: 'Invalid product list or location' });
    }
    try {
        const frequent = req.user ? await favorites(req.user._id) : [];
        const ids = [...new Set([...recent, ...frequent])];
        if (!ids.length) return res.json({ frequent: [], recent: [] });
        const products = await Product.find({
            _id: { $in: ids }, inStock: true, isHidden: { $ne: true }, approvalStatus: 'approved',
        }).select('name image price originalPrice quantity unit mrp shopId inStock deliveryTime discount')
            .populate({ path: 'shopId', match: { isActive: true, archivedAt: null },
                select: 'name isOpen location deliverySettings.maxRange' }).lean();
        const available = new Map();
        for (const product of products) {
            const shop = product.shopId;
            if (!shop) continue;
            if (point) {
                const [x, y] = shop.location?.coordinates || [];
                if (!coordinates(y, x) || getDistanceFromLatLonInKm(point.lat, point.lng, y, x) >
                    (shop.deliverySettings?.maxRange ?? 5)) continue;
            }
            available.set(String(product._id), {
                ...product, shopId: { _id: shop._id, name: shop.name, isOpen: shop.isOpen },
                shopIsOpen: shop.isOpen !== false,
            });
        }
        const cards = list => list.map(id => available.get(id)).filter(Boolean).slice(0, 8);
        return res.json({ frequent: cards(frequent), recent: cards([...new Set(recent)]) });
    } catch {
        return res.status(500).json({ message: 'Could not load recommendations' });
    }
};
