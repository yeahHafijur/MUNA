const withVendorPhones = require('../utils/adminOrderContacts');
const mongoose = require('mongoose');
const moment = require('moment-timezone');
const Shop = require('../models/Shop');
const Product = require('../models/Product');
const Order = require('../models/Order');
const MasterProduct = require('../models/MasterProduct');
const VendorRequest = require('../models/VendorRequest');
const { dayRange } = require('../utils/dateRange');

const activeStatuses = ['pending', 'accepted', 'preparing', 'out_for_delivery'];

const getAdminOverview = async (req, res) => {
    try {
        const date =
            req.query.date || moment.tz('Asia/Kolkata').format('YYYY-MM-DD');
        const range = dayRange(date);
        const [
            shops,
            requests,
            masterProducts,
            pendingProducts,
            activeOrders,
            recentOrders,
            daily,
            reviewQueue,
            productQueue,
        ] = await Promise.all([
            Shop.aggregate([
                { $match: { archivedAt: null } },
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        active: {
                            $sum: {
                                $cond: [{ $ne: ['$isActive', false] }, 1, 0],
                            },
                        },
                        open: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            { $ne: ['$isActive', false] },
                                            { $eq: ['$isOpen', true] },
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                    },
                },
            ]),
            VendorRequest.aggregate([
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            MasterProduct.countDocuments({ status: 'approved' }),
            Product.countDocuments({ approvalStatus: 'pending' }),
            Order.countDocuments({ status: { $in: activeStatuses } }),
            Order.find({ status: { $in: activeStatuses } })
                .select('shopId status createdAt')
                .sort({ createdAt: -1, _id: -1 })
                .limit(5)
                .populate('shopId', 'name vendorId')
                .lean()
                .then(withVendorPhones),
            Order.aggregate([
                { $match: { createdAt: range } },
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            VendorRequest.find({ status: { $in: ['pending', 'contacted'] } })
                .select('name shopName status createdAt')
                .sort({ createdAt: 1, _id: 1 })
                .limit(4)
                .lean(),
            Product.find({ approvalStatus: 'pending' })
                .select('name shopId createdAt')
                .populate('shopId', 'name')
                .sort({ createdAt: 1, _id: 1 })
                .limit(4)
                .lean(),
        ]);
        const requestCounts = Object.fromEntries(
            requests.map((row) => [row._id, row.count]),
        );
        const dailyCounts = Object.fromEntries(
            daily.map((row) => [row._id, row.count]),
        );
        const storeCounts = shops[0] || { total: 0, active: 0, open: 0 };
        res.set('Cache-Control', 'private, no-store');
        return res.json({
            date,
            timezone: 'Asia/Kolkata',
            asOf: new Date().toISOString(),
            shops: {
                total: storeCounts.total,
                active: storeCounts.active,
                open: storeCounts.open,
                inactive: storeCounts.total - storeCounts.active,
            },
            catalog: { masterProducts, pendingProducts },
            requests: {
                pending: requestCounts.pending || 0,
                contacted: requestCounts.contacted || 0,
                awaitingReview:
                    (requestCounts.pending || 0) +
                    (requestCounts.contacted || 0),
            },
            orders: {
                active: activeOrders,
                recent: recentOrders,
                today: daily.reduce((sum, row) => sum + row.count, 0),
                deliveredToday: dailyCounts.delivered || 0,
            },
            reviewQueue,
            productQueue,
        });
    } catch (error) {
        return res
            .status(error.statusCode || 500)
            .json({
                message: error.statusCode
                    ? error.message
                    : 'Could not load admin overview',
            });
    }
};

const getAdminShop = async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id))
        return res.status(400).json({ message: 'Invalid shop ID' });
    try {
        const shop = await Shop.findById(req.params.id)
            .select(
                'name address image category vendorId isOpen isActive archivedAt location deliverySettings autoSchedule udyamNumber',
            )
            .populate('vendorId', 'name email phone')
            .lean();
        if (!shop) return res.status(404).json({ message: 'Shop not found' });
        res.set('Cache-Control', 'private, no-store');
        return res.json(shop);
    } catch {
        return res.status(500).json({ message: 'Could not load shop details' });
    }
};

module.exports = { getAdminOverview, getAdminShop };
