const { coordinates } = require('../utils/delivery');
const Shop = require('../models/Shop');
const Product = require('../models/Product');
const Category = require('../models/ItemCategory');
const { resolveCategory } = require('../utils/catalogue');
const { escapeSearch } = require('../utils/marketplace');

const pageNumber = (value) =>
    Math.max(1, Math.min(10000, Number.parseInt(value, 10) || 1));
const facet = (page, limit) => ({
    $facet: {
        rows: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        count: [{ $count: 'total' }],
    },
});
const unpack = (result, page, limit) => ({
    rows: result[0]?.rows || [],
    pagination: {
        page,
        limit,
        total: result[0]?.count[0]?.total || 0,
        pages: Math.ceil((result[0]?.count[0]?.total || 0) / limit),
    },
});

const globalSearch = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        if (req.query.q !== undefined && typeof req.query.q !== 'string')
            return res.status(400).json({ message: 'Enter a search term' });
        const query = (req.query.q || '').trim();
        if (query.length > 100)
            return res
                .status(400)
                .json({ message: 'Search is limited to 100 characters' });
        const page = pageNumber(req.query.page),
            shopPage = pageNumber(req.query.shopPage),
            limit = 20,
            shopLimit = 10;
        if (!query)
            return res.json({
                shops: [],
                products: [],
                pagination: {
                    products: { page: 1, pages: 0, total: 0, limit },
                    shops: { page: 1, pages: 0, total: 0, limit: shopLimit },
                },
            });
        const regex = { $regex: escapeSearch(query), $options: 'i' },
            availableOnly = req.query.available === 'true';
        const shopFilter = { isActive: { $ne: false }, archivedAt: null };
        if (availableOnly) shopFilter.isOpen = true;
        // Filter before both pagination facets so counts and product pages stay accurate.
        if (req.query.lat !== undefined || req.query.lng !== undefined) {
            const point = coordinates(req.query.lat, req.query.lng);
            if (!point) return res.status(400).json({ message: 'Invalid delivery location' });
            const nearby = await Shop.aggregate([
                { $geoNear: {
                    near: { type: 'Point', coordinates: [point.lng, point.lat] },
                    spherical: true, distanceField: 'km', distanceMultiplier: 0.001,
                    query: { ...shopFilter },
                } },
                { $match: { $expr: { $lte: ['$km', { $ifNull: ['$deliverySettings.maxRange', 5] }] } } },
                { $project: { _id: 1 } },
            ]).option({ maxTimeMS: 5000 });
            shopFilter._id = { $in: nearby.map(shop => shop._id) };
        }
        const [shopResult, productResult] = await Promise.all([
            Shop.aggregate([
                {
                    $match: {
                        ...shopFilter,
                        $or: [{ name: regex }, { category: regex }],
                    },
                },
                {
                    $project: {
                        name: 1,
                        address: 1,
                        image: 1,
                        category: 1,
                        isOpen: 1,
                    },
                },
                { $sort: { isOpen: -1, name: 1, _id: 1 } },
                facet(shopPage, shopLimit),
            ]).option({ maxTimeMS: 5000 }),
            searchProducts(regex, availableOnly, shopFilter, page, limit),
        ]);
        const shops = unpack(shopResult, shopPage, shopLimit),
            products = unpack(productResult, page, limit);
        return res.json({
            shops: shops.rows,
            products: products.rows,
            pagination: { shops: shops.pagination, products: products.pagination },
        });
    } catch (error) {
        console.error('[Search]', error.name);
        return res.status(503).json({
            message: 'Search is unavailable right now. Please retry.',
        });
    }
};

// Bound the ID lists sent to MongoDB. Large directories use the join path
// instead of truncating results or constructing an unbounded query document.
const directoryLimit = 1000;
const shopJoin = filter => [
    { $lookup: { from: 'shops', localField: 'shopId', foreignField: '_id', as: 'shop' } },
    { $unwind: '$shop' },
    { $match: Object.fromEntries(Object.entries(filter).map(([key, value]) => ['shop.' + key, value])) },
];
const cardFields = {
    name: 1, price: 1, image: 1, quantity: 1, inStock: 1, shopId: 1,
    category: '$categoryLabel', shopName: '$shop.name',
    shopAddress: '$shop.address', shopIsOpen: '$shop.isOpen',
};

async function searchProducts(regex, availableOnly, shopFilter, page, limit) {
    const [categories, shops] = await Promise.all([
        Category.find({ name: regex }).select('_id shopId isGlobal').limit(directoryLimit + 1).maxTimeMS(5000).lean(),
        Shop.find(shopFilter).select('_id isOpen').limit(directoryLimit + 1).maxTimeMS(5000).lean(),
    ]);
    if (!shops.length) return [];
    const filter = {
        approvalStatus: 'approved',
        isHidden: { $ne: true },
        ...(availableOnly ? { inStock: true } : {}),
    };
    const prepare = [], hydrate = [];
    // A hex substring may match a raw string ID but not its resolved label.
    // Resolve those candidates before counting, as well as oversized lookups.
    const hexTerm = /^[a-f0-9]{1,24}$/i.test(regex.$regex);
    if (categories.length <= directoryLimit) {
        filter.$or = [{ name: regex }, { category: regex }];
        const categoryId = { $convert: { input: '$category', to: 'objectId', onError: null, onNull: null } };
        const globalIds = categories.filter(c => c.isGlobal).map(c => c._id);
        const localPairs = categories.filter(c => !c.isGlobal && c.shopId).map(c => [c._id, c.shopId]);
        if (globalIds.length) filter.$or.push({ $expr: { $in: [categoryId, globalIds] } });
        if (localPairs.length) filter.$or.push({ $expr: { $in: [[categoryId, '$shopId'], localPairs] } });
    }
    if (categories.length > directoryLimit || hexTerm) {
        prepare.push(...resolveCategory(''),
            { $match: { $or: [{ name: regex }, { categoryLabel: regex }] } });
    } else {
        hydrate.push(...resolveCategory(''));
    }
    if (shops.length <= directoryLimit) {
        filter.shopId = { $in: shops.map(shop => shop._id) };
        const open = shops.filter(shop => shop.isOpen).map(shop => shop._id);
        prepare.push({ $set: { shopIsOpen: { $in: ['$shopId', open] } } });
        hydrate.push(...shopJoin(shopFilter));
    } else {
        prepare.push(...shopJoin(shopFilter), { $set: { shopIsOpen: '$shop.isOpen' } });
    }
    return Product.aggregate([
        { $match: filter },
        ...prepare,
        { $facet: {
            rows: [
                { $sort: { shopIsOpen: -1, inStock: -1, name: 1, _id: 1 } },
                { $skip: (page - 1) * limit }, { $limit: limit },
                ...hydrate,
                { $project: cardFields },
            ],
            count: [{ $count: 'total' }],
        } },
    ]).option({ maxTimeMS: 5000 });
}
module.exports = { globalSearch };
