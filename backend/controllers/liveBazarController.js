const mongoose = require('mongoose');
const crypto = require('node:crypto');
const LiveBazarItem = require('../models/LiveBazarItem');
const User = require('../models/User');
const { coordinates } = require('../utils/delivery');
const {
    fail,
    validId,
    pagination,
    escapeSearch,
    requestId,
    sendError,
    publicItem,
} = require('../utils/marketplace');

const cleanup = async (uploaded) => {
    if (!uploaded?.public_id) return;
    try {
        await require('../utils/cloudinary').cloudinary.uploader.destroy(
            uploaded.public_id,
        );
    } catch {
        console.error('[DailyMarket] Upload cleanup failed');
    }
};
const postItem = async (req, res) => {
    let uploaded;
    let clientRequestId;
    let hash;
    try {
        const {
            title,
            price,
            description = '',
            area = '',
            longitude,
            latitude,
            durationHours = 24,
        } = req.body || {};
        const point = coordinates(latitude, longitude);
        const hours = Number(durationHours),
            amount = Number(price);
        if (
            typeof title !== 'string' ||
            !title.trim() ||
            title.length > 200 ||
            !point
        )
            fail(400, 'Enter a title and a valid listing location');
        if (
            typeof description !== 'string' ||
            description.length > 2000 ||
            typeof area !== 'string' ||
            area.length > 120
        )
            fail(400, 'Check the description and area');
        if (
            !['string', 'number'].includes(typeof price) ||
            !Number.isFinite(amount) ||
            amount < 0.01 ||
            amount > 10000000
        )
            fail(400, 'Enter a price between Rs 0.01 and Rs 1 crore');
        if (!Number.isInteger(hours) || hours < 1 || hours > 168)
            fail(400, 'Listing duration must be 1 to 168 whole hours');
        if (!req.file) fail(400, 'A listing photo is required');
        clientRequestId = requestId(
            req.body.clientRequestId || req.get('Idempotency-Key'),
        );
        hash = crypto
            .createHash('sha256')
            .update(
                JSON.stringify({
                    title: title.trim(),
                    price: amount,
                    description: description.trim(),
                    area: area.trim(),
                    ...point,
                    hours,
                }),
            )
            .update(req.file.buffer)
            .digest('hex');
        if (clientRequestId) {
            const existing = await LiveBazarItem.findOne({
                userId: req.user._id,
                clientRequestId,
            }).select('+requestHash');
            if (existing) {
                if (existing.requestHash !== hash)
                    fail(
                        409,
                        'This retry identifier was used for a different listing',
                    );
                return res.json({
                    message: 'Listing already posted',
                    item: publicItem(existing),
                });
            }
        }
        uploaded = await require('../utils/cloudinary').uploadStream(
            req.file.buffer,
            'muna/live_bazar',
        );
        const item = await mongoose.connection.transaction(async (session) => {
            const owner = await User.findByIdAndUpdate(
                req.user._id,
                { $inc: { __v: 1 } },
                { session },
            );
            if (!owner) fail(401, 'Please sign in again');
            if (
                (await LiveBazarItem.countDocuments({
                    userId: owner._id,
                    status: 'active',
                    expiresAt: { $gt: new Date() },
                }).session(session)) >= 100
            )
                fail(400, 'Manage your existing listings before posting more');
            const [created] = await LiveBazarItem.create(
                [
                    {
                        userId: owner._id,
                        title: title.trim(),
                        price: Math.round(amount * 100) / 100,
                        description: description.trim(),
                        area: area.trim(),
                        image: uploaded.secure_url,
                        imagePublicId: uploaded.public_id,
                        location: {
                            type: 'Point',
                            coordinates: [point.lng, point.lat],
                        },
                        expiresAt: new Date(Date.now() + hours * 3600000),
                        clientRequestId,
                        requestHash: hash,
                    },
                ],
                { session },
            );
            return created;
        });
        return res
            .status(201)
            .json({ message: 'Listing posted', item: publicItem(item) });
    } catch (error) {
        await cleanup(uploaded);
        if (error.code === 11000 && clientRequestId) {
            const existing = await LiveBazarItem.findOne({
                userId: req.user._id,
                clientRequestId,
            }).select('+requestHash');
            if (existing && existing.requestHash === hash)
                return res.json({
                    message: 'Listing already posted',
                    item: publicItem(existing),
                });
            if (existing)
                return res
                    .status(409)
                    .json({
                        message:
                            'This retry identifier was used for a different listing',
                    });
        }
        return sendError(res, error);
    }
};

const getNearbyItems = async (req, res) => {
    try {
        res.set('Cache-Control', 'no-store');
        const point = coordinates(req.query.lat, req.query.lng);
        const radius = Number(req.query.maxDistance ?? 10);
        const search = req.query.search || '';
        if (!point || !Number.isFinite(radius) || radius < 1 || radius > 100)
            fail(
                400,
                'Choose a valid location and radius between 1 and 100 km',
            );
        if (typeof search !== 'string' || search.length > 100)
            fail(400, 'Search is limited to 100 characters');
        const filter = { status: 'active', expiresAt: { $gt: new Date() } };
        if (search)
            filter.title = { $regex: escapeSearch(search), $options: 'i' };
        const { page, limit } = pagination(req.query);
        const paginated = req.query.paginated === 'true';
        const pipeline = [
            {
                $geoNear: {
                    near: {
                        type: 'Point',
                        coordinates: [point.lng, point.lat],
                    },
                    distanceField: 'distanceMeters',
                    spherical: true,
                    maxDistance: radius * 1000,
                    query: filter,
                },
            },
            {
                $lookup: {
                    from: 'users',
                    localField: 'userId',
                    foreignField: '_id',
                    as: 'seller',
                    pipeline: [{ $project: { name: 1, profilePic: 1 } }],
                },
            },
            { $unwind: '$seller' },
            { $set: { userId: '$seller' } },
            {
                $unset: [
                    'seller',
                    'imagePublicId',
                    'clientRequestId',
                    'requestHash',
                ],
            },
            { $sort: { distanceMeters: 1, createdAt: -1, _id: -1 } },
        ];
        if (!paginated)
            return res.json(
                (
                    await LiveBazarItem.aggregate([
                        ...pipeline,
                        { $limit: 200 },
                    ])
                ).map(publicItem),
            );
        const [result] = await LiveBazarItem.aggregate([
            ...pipeline,
            {
                $facet: {
                    rows: [{ $skip: (page - 1) * limit }, { $limit: limit }],
                    count: [{ $count: 'total' }],
                },
            },
        ]);
        const total = result.count[0]?.total || 0;
        return res.json({
            items: result.rows.map(publicItem),
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        });
    } catch (error) {
        return sendError(res, error);
    }
};

const getMyItems = async (req, res) => {
    try {
        const filter = { userId: req.user._id };
        if (req.query.status === 'expired')
            filter.expiresAt = { $lte: new Date() };
        else if (req.query.status && req.query.status !== 'all') {
            if (!['active', 'soldout'].includes(req.query.status))
                fail(400, 'Invalid listing status');
            filter.status = req.query.status;
            filter.expiresAt = { $gt: new Date() };
        }
        const { page, limit } = pagination(req.query);
        const paginated = req.query.paginated === 'true';
        const [items, total] = await Promise.all([
            LiveBazarItem.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(paginated ? (page - 1) * limit : 0)
                .limit(paginated ? limit : 200)
                .lean(),
            paginated ? LiveBazarItem.countDocuments(filter) : 0,
        ]);
        return res.json(
            paginated
                ? {
                      items,
                      pagination: {
                          page,
                          limit,
                          total,
                          pages: Math.ceil(total / limit),
                      },
                  }
                : items,
        );
    } catch (error) {
        return sendError(res, error);
    }
};
const updateStatus = async (req, res) => {
    try {
        if (
            !validId(req.params.id) ||
            !['active', 'soldout'].includes(req.body.status)
        )
            fail(400, 'Invalid listing or status');
        const item = await LiveBazarItem.findOneAndUpdate(
            {
                _id: req.params.id,
                userId: req.user._id,
                expiresAt: { $gt: new Date() },
            },
            { $set: { status: req.body.status } },
            { returnDocument: 'after' },
        );
        if (!item)
            fail(
                404,
                'Listing is unavailable, expired or not owned by this account',
            );
        return res.json({
            message:
                req.body.status === 'soldout'
                    ? 'Marked as sold'
                    : 'Listing reactivated',
            item: publicItem(item),
        });
    } catch (error) {
        return sendError(res, error);
    }
};
const deleteItem = async (req, res) => {
    try {
        if (!validId(req.params.id)) fail(400, 'Invalid listing ID');
        const item = await LiveBazarItem.findOneAndDelete({
            _id: req.params.id,
            userId: req.user._id,
        }).select('+imagePublicId');
        if (!item) fail(404, 'Listing not found in your account');
        await cleanup({ public_id: item.imagePublicId });
        return res.json({ message: 'Listing deleted' });
    } catch (error) {
        return sendError(res, error);
    }
};
const getItemById = async (req, res) => {
    try {
        res.set('Cache-Control', 'no-store');
        if (!validId(req.params.id)) fail(400, 'Invalid listing ID');
        const item = await LiveBazarItem.findOne({
            _id: req.params.id,
            status: 'active',
            expiresAt: { $gt: new Date() },
        })
            .populate('userId', 'name profilePic')
            .lean();
        if (!item?.userId)
            fail(404, 'This listing is sold, expired or unavailable');
        return res.json(publicItem(item));
    } catch (error) {
        return sendError(res, error);
    }
};
module.exports = {
    postItem,
    getNearbyItems,
    getMyItems,
    updateStatus,
    deleteItem,
    getItemById,
};
