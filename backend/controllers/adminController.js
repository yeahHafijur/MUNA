const mongoose = require('mongoose');
const User = require('../models/User');
const Shop = require('../models/Shop');
const ShopCategory = require('../models/ShopCategory');
const VendorRequest = require('../models/VendorRequest');
const { coordinates } = require('../utils/delivery');
const { sendAndSaveNotification } = require('../utils/notificationService');

const fail = (statusCode, message) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
};
const textField = (body, key, max, required = true) => {
    const value = body[key];
    if (value === undefined && !required) return '';
    if (
        typeof value !== 'string' ||
        value.trim().length > max ||
        (required && !value.trim())
    )
        fail(400, 'Invalid ' + key);
    return value.trim();
};

const onboardVendorAndShop = async (req, res) => {
    let uploaded;
    let committed = false;
    try {
        if (req.user.role !== 'super_admin') fail(403, 'Admin access required');
        const body = req.body || {};
        const vendorName = textField(body, 'vendorName', 160);
        const vendorEmail = textField(body, 'vendorEmail', 254).toLowerCase();
        const vendorPhone = textField(body, 'vendorPhone', 24).replace(
            /[\s()-]/g,
            '',
        );
        const shopName = textField(body, 'shopName', 160);
        const shopAddress = textField(body, 'shopAddress', 600);
        const shopCategory =
            textField(body, 'shopCategory', 100, false) || 'General';
        const udyamNumber = textField(body, 'udyamNumber', 100, false);
        const openTime = textField(body, 'openTime', 5);
        const closeTime = textField(body, 'closeTime', 5);
        const location = coordinates(body.shopLat, body.shopLng);
        if (
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vendorEmail) ||
            !/^\+?\d{10,15}$/.test(vendorPhone)
        )
            fail(400, 'Valid email and phone are required');
        if (!location) fail(400, 'Valid shop coordinates are required');
        if (
            ![openTime, closeTime].every((value) =>
                /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
            )
        )
            fail(400, 'Valid opening and closing times are required');
        for (const id of [body.shopCategoryId, body.requestId]) {
            if (id && !mongoose.isObjectIdOrHexString(id))
                fail(400, 'Invalid category or request ID');
        }
        const category = body.shopCategoryId
            ? await ShopCategory.findById(body.shopCategoryId).lean()
            : null;
        if (body.shopCategoryId && !category)
            fail(400, 'Invalid shop category selected');
        let image = textField(body, 'existingImage', 2048, false);
        if (image) {
            let url;
            try {
                url = new URL(image);
            } catch {
                fail(400, 'Invalid shop image URL');
            }
            if (!['http:', 'https:'].includes(url.protocol))
                fail(400, 'Invalid shop image URL');
        }
        if (req.file) {
            uploaded = await require('../utils/cloudinary').uploadStream(
                req.file.buffer,
                'muna/shops',
            );
            image = uploaded.secure_url;
        }

        const result = await mongoose.connection.transaction(
            async (session) => {
                const request = body.requestId
                    ? await VendorRequest.findById(body.requestId).session(
                          session,
                      )
                    : null;
                if (body.requestId && !request)
                    fail(404, 'Vendor request not found');
                if (
                    request &&
                    !['pending', 'contacted'].includes(request.status)
                )
                    fail(409, 'This request has already been resolved');
                let vendor = await User.findOne({ email: vendorEmail }).session(
                    session,
                );
                if (vendor?.role === 'super_admin')
                    fail(400, 'A super admin account cannot become a vendor');
                if (vendor) {
                    // Serialize onboarding on the owner record, even when submitted details are unchanged.
                    vendor = await User.findOneAndUpdate(
                        { _id: vendor._id },
                        {
                            $set: {
                                name: vendorName,
                                phone: vendorPhone,
                                role: 'vendor',
                            },
                            $inc: { __v: 1 },
                        },
                        {
                            returnDocument: 'after',
                            runValidators: true,
                            session,
                        },
                    );
                    if (
                        await Shop.exists({
                            vendorId: vendor._id,
                            archivedAt: null,
                        }).session(session)
                    )
                        fail(409, 'This vendor already has a shop');
                } else {
                    [vendor] = await User.create(
                        [
                            {
                                name: vendorName,
                                email: vendorEmail,
                                phone: vendorPhone,
                                role: 'vendor',
                            },
                        ],
                        { session },
                    );
                }
                const [shop] = await Shop.create(
                    [
                        {
                            name: shopName,
                            address: shopAddress,
                            category: category?.name || shopCategory,
                            shopCategoryId: category?._id || null,
                            udyamNumber,
                            vendorId: vendor._id,
                            image,
                            location: {
                                type: 'Point',
                                coordinates: [location.lng, location.lat],
                            },
                            autoSchedule: {
                                enabled: true,
                                openTime,
                                closeTime,
                            },
                        },
                    ],
                    { session },
                );
                if (request) {
                    request.status = 'approved';
                    request.shopId = shop._id;
                    await request.save({ session });
                }
                return {
                    vendor: {
                        _id: vendor._id,
                        name: vendor.name,
                        phone: vendor.phone,
                    },
                    shop: {
                        _id: shop._id,
                        name: shop.name,
                        address: shop.address,
                    },
                };
            },
        );
        committed = true;
        res.set('Cache-Control', 'private, no-store');
        return res
            .status(201)
            .json({ message: 'Vendor and shop created', ...result });
    } catch (error) {
        if (uploaded?.public_id && !committed) {
            try {
                await require('../utils/cloudinary').cloudinary.uploader.destroy(
                    uploaded.public_id,
                );
            } catch (cleanupError) {
                console.error('[Onboarding image cleanup]', cleanupError.name);
            }
        }
        const status =
            error.statusCode ||
            (error.code === 11000
                ? 409
                : error.name === 'ValidationError'
                  ? 400
                  : 500);
        return res
            .status(status)
            .json({
                message: error.statusCode
                    ? error.message
                    : status === 409
                      ? 'Email or phone already belongs to another account'
                      : status === 400
                        ? 'Invalid vendor or shop details'
                        : 'Could not create vendor and shop',
            });
    }
};

// 2. Broadcast Notification to Users (Super Admin only)
const broadcastNotification = async (req, res) => {
    try {
        const { title, message, targetAudience } = req.body;

        if (!title || !title.trim()) {
            return res.status(400).json({ message: 'Title is required.' });
        }
        if (!message || !message.trim()) {
            return res.status(400).json({ message: 'Message is required.' });
        }

        const validAudiences = ['all', 'customers', 'vendors'];
        const audience = validAudiences.includes(targetAudience)
            ? targetAudience
            : 'all';

        // Build query based on target audience
        let filter = {};
        if (audience === 'customers') {
            filter.role = 'customer';
        } else if (audience === 'vendors') {
            filter.role = 'vendor';
        }
        // 'all' = no filter, everyone gets it

        // Only get users who have at least one FCM token (they can receive pushes)
        const users = await User.find(filter).select('_id').lean();
        const userIds = users.map((u) => u._id);

        if (userIds.length === 0) {
            return res
                .status(400)
                .json({ message: 'No users found for the selected audience.' });
        }

        // Fire-and-forget: send notifications in the background
        sendAndSaveNotification(userIds, title.trim(), message.trim(), {
            actionUrl: '/notifications',
            route: '/notifications',
            type: 'broadcast',
        });

        res.status(200).json({
            message: `Broadcast sent to ${userIds.length} ${audience === 'all' ? 'users' : audience}!`,
            recipientCount: userIds.length,
        });
    } catch (error) {
        console.error('broadcastNotification error:', error);
        res.status(500).json({ message: 'Failed to send broadcast.' });
    }
};

module.exports = {
    onboardVendorAndShop,
    broadcastNotification,
};
