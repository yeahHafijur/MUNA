const Shop = require('../models/Shop');
const Product = require('../models/Product');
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
            Product.aggregate([
                {
                    $match: {
                        approvalStatus: 'approved',
                        isHidden: { $ne: true },
                        ...(availableOnly ? { inStock: true } : {}),
                    },
                },
                {
                    $lookup: {
                        from: 'itemcategories',
                        let: {
                            categoryId: {
                                $convert: {
                                    input: '$category',
                                    to: 'objectId',
                                    onError: null,
                                    onNull: null,
                                },
                            },
                            shop: '$shopId',
                        },
                        pipeline: [
                            {
                                $match: {
                                    $expr: {
                                        $and: [
                                            { $eq: ['$_id', '$$categoryId'] },
                                            {
                                                $or: [
                                                    {
                                                        $eq: [
                                                            '$isGlobal',
                                                            true,
                                                        ],
                                                    },
                                                    {
                                                        $eq: [
                                                            '$shopId',
                                                            '$$shop',
                                                        ],
                                                    },
                                                ],
                                            },
                                        ],
                                    },
                                },
                            },
                            { $project: { name: 1 } },
                        ],
                        as: 'categoryInfo',
                    },
                },
                {
                    $set: {
                        categoryLabel: {
                            $ifNull: [
                                { $arrayElemAt: ['$categoryInfo.name', 0] },
                                {
                                    $cond: [
                                        {
                                            $eq: [
                                                { $type: '$category' },
                                                'string',
                                            ],
                                        },
                                        '$category',
                                        '',
                                    ],
                                },
                            ],
                        },
                    },
                },
                {
                    $match: {
                        $or: [{ name: regex }, { categoryLabel: regex }],
                    },
                },
                {
                    $lookup: {
                        from: 'shops',
                        localField: 'shopId',
                        foreignField: '_id',
                        pipeline: [
                            { $match: shopFilter },
                            { $project: { name: 1, address: 1, isOpen: 1 } },
                        ],
                        as: 'shop',
                    },
                },
                { $unwind: '$shop' },
                {
                    $project: {
                        name: 1,
                        price: 1,
                        image: 1,
                        quantity: 1,
                        inStock: 1,
                        shopId: 1,
                        category: '$categoryLabel',
                        shopName: '$shop.name',
                        shopAddress: '$shop.address',
                        shopIsOpen: '$shop.isOpen',
                    },
                },
                { $sort: { shopIsOpen: -1, inStock: -1, name: 1, _id: 1 } },
                facet(page, limit),
            ]).option({ maxTimeMS: 5000 }),
        ]);
        const shops = unpack(shopResult, shopPage, shopLimit),
            products = unpack(productResult, page, limit);
        return res.json({
            shops: shops.rows,
            products: products.rows,
            pagination: {
                shops: shops.pagination,
                products: products.pagination,
            },
        });
    } catch (error) {
        console.error('[Search]', error.name);
        return res
            .status(503)
            .json({
                message: 'Search is unavailable right now. Please retry.',
            });
    }
};
module.exports = { globalSearch };
