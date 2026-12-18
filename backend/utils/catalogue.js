const mongoose = require('mongoose');
const Product = require('../models/Product');
const Shop = require('../models/Shop');
const { escapeSearch } = require('./marketplace');

// Resolve IDs with an equality join. Never use a different shop's private name.
function resolveCategory(fallback = 'General') {
    return [
        { $set: { categoryId: { $convert: {
            input: '$category', to: 'objectId', onError: null, onNull: null,
        } } } },
        { $lookup: { from: 'itemcategories', localField: 'categoryId', foreignField: '_id', as: 'info' } },
        { $set: { info: { $first: '$info' } } },
        { $set: { categoryLabel: { $cond: [
            { $or: [{ $eq: ['$info.isGlobal', true] }, { $eq: ['$info.shopId', '$shopId'] }] },
            { $ifNull: ['$info.name', fallback] },
            { $cond: [
                { $and: [{ $eq: [{ $type: '$category' }, 'string'] }, { $ne: ['$category', ''] }] },
                '$category', fallback,
            ] },
        ] } } },
        { $unset: ['info', 'categoryId'] },
    ];
}

async function cataloguePage(req, res) {
    const { shopId } = req.params;
    const { cursor, limit = '24', category = '', q = '', exclude } = req.query;
    const validId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
    if (!validId(shopId) || (exclude !== undefined && !validId(exclude)) ||
        typeof limit !== 'string' || !/^(?:[1-9]|1[0-9]|2[0-4])$/.test(limit) ||
        typeof category !== 'string' || category.length > 256 ||
        typeof q !== 'string' || q.length > 100 ||
        (cursor !== undefined && (typeof cursor !== 'string' || !/^[01]:[a-f0-9]{24}$/i.test(cursor)))) {
        return res.status(400).json({ message: 'Invalid catalogue parameters' });
    }
    const id = new mongoose.Types.ObjectId(shopId);
    const visible = { shopId: id, approvalStatus: 'approved', isHidden: { $ne: true } };
    const filter = { ...visible };
    if (exclude) filter._id = { $ne: new mongoose.Types.ObjectId(exclude) };
    // Stock first, then immutable ID. Continue across the in-stock boundary.
    if (cursor) {
        const inStock = cursor[0] === '1';
        filter.$or = [{ inStock, _id: { $gt: new mongoose.Types.ObjectId(cursor.slice(2)) } }];
        if (inStock) filter.$or.push({ inStock: false });
    }
    const size = Number(limit);
    const popular = req.query.popular === 'true' && !cursor && !exclude && !category && !q;
    const rows = [
        { $match: filter },
        { $sort: popular
            ? { inStock: -1, salesCount: -1, isFeatured: -1, _id: 1 }
            : { inStock: -1, _id: 1 } },
    ];
    if (!category && !q) rows.push({ $limit: popular ? Math.min(size, 6) : size + 1 });
    rows.push(...resolveCategory());
    if (category) rows.push({ $match: { categoryLabel: category } });
    if (q) {
        const pattern = { $regex: escapeSearch(q), $options: 'i' };
        rows.push({ $match: { $or: [{ name: pattern }, { categoryLabel: pattern }] } });
    }
    rows.push({ $limit: size + 1 }, { $project: {
        name: 1, price: 1, mrp: 1, image: 1, quantity: 1, shopId: 1,
        inStock: 1, category: '$categoryLabel',
    } });
    // Group before resolving labels so counts cost one join per distinct category.
    const summary = [
        { $match: visible },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $set: { category: '$_id', shopId: id } },
        ...resolveCategory(),
        { $group: { _id: '$categoryLabel', count: { $sum: '$count' } } },
    ];
    const [shop, items, counts] = await Promise.all([
        Shop.exists({ _id: id, isActive: { $ne: false }, archivedAt: null }),
        Product.aggregate(rows).option({ maxTimeMS: 5000 }),
        !cursor && !exclude && !q && !category
            ? Product.aggregate(summary).option({ maxTimeMS: 5000 }) : null,
    ]);
    if (!shop) return res.status(404).json({ message: 'Shop not found' });
    const more = items.length > size;
    if (more) items.pop();
    const last = items.at(-1);
    return res.json({
        items,
        nextCursor: more ? (last.inStock ? '1:' : '0:') + last._id : null,
        ...(counts && { counts: Object.fromEntries(counts.map(row => [row._id, row.count])) }),
    });
}

module.exports = { resolveCategory, cataloguePage };
