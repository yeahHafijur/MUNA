const withVendorPhones = require('../utils/adminOrderContacts');
const Order = require('../models/Order');
const crypto = require('crypto');
const mongoose = require('mongoose');
const moment = require('moment-timezone');
const Product = require('../models/Product');
const Shop = require('../models/Shop');
const User = require('../models/User');
const { calculateDeliveryQuote, coordinates, toPaise } = require('../utils/delivery');
const { dayRange } = require('../utils/dateRange');
const { sendAndSaveNotification } = require('../utils/notificationService');
const { normalizeOrderItems, priceOrderItems } = require('../utils/orderItems');

const ACTIVE_STATUSES = ['pending', 'accepted', 'preparing', 'out_for_delivery'];
const TRANSITIONS = {
    pending: ['accepted', 'cancelled'], accepted: ['preparing', 'cancelled'],
    preparing: ['out_for_delivery', 'cancelled'], out_for_delivery: ['delivered'],
    delivered: [], cancelled: []
};
const fail = (statusCode, message) => { throw Object.assign(new Error(message), { statusCode }); };
const validId = id => typeof id === 'string' && mongoose.isObjectIdOrHexString(id);
const pagination = query => ({
    page: Math.max(parseInt(query.page, 10) || 1, 1),
    limit: Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100)
});
const sendError = (res, error) => {
    const status = error.statusCode || (error.code === 11000 ? 409 : ['ValidationError', 'CastError'].includes(error.name) ? 400 : 500);
    if (status === 500) console.error('[Orders]', error.name, error.code || '');
    return res.status(status).json({ message: status === 500 ? 'Something went wrong. Please try again.' : error.code === 11000 ? 'This phone number is already registered.' : error.message });
};
const safeVendorOrder = order => {
    const data = order.toObject ? order.toObject() : { ...order };
    for (const key of ['deliveryOtp', 'otpAttempts', 'otpLockedUntil', 'idempotencyKey', 'requestHash']) delete data[key];
    return data;
};

// Prices and delivery are re-read inside the transaction; retry keys belong to one customer.
const placeOrder = async (req, res) => {
    const { shopId, items, deliveryLocation, customerPhone, instructions = '', expectedTotal } = req.body || {};
    let idempotencyKey;
    let requestHash;
    try {
        if (!validId(shopId)) fail(400, 'Invalid Shop ID');
        if (typeof instructions !== 'string' || instructions.length > 2000) fail(400, 'Instructions must be no longer than 2000 characters');
        if (typeof deliveryLocation?.address !== 'string' || !deliveryLocation.address.trim() || deliveryLocation.address.length > 1000) fail(400, 'A delivery address is required');
        const normalized = normalizeOrderItems(items);
        if (expectedTotal !== undefined && (!['number', 'string'].includes(typeof expectedTotal) || String(expectedTotal).trim() === '')) fail(400, 'Invalid confirmed total');
        const confirmedTotal = expectedTotal === undefined ? undefined : toPaise(expectedTotal);
        const key = req.get('Idempotency-Key');
        if (key !== undefined) {
            if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) fail(400, 'Invalid order request key');
            idempotencyKey = key;
        }
        const normalizedItems = [...normalized.entries()].sort(([a], [b]) => a.localeCompare(b));
        const location = coordinates(deliveryLocation.lat, deliveryLocation.lng);
        if (!location) fail(400, 'A valid delivery location is required');
        const receiver = req.body.recipient;
        let recipient;
        if (receiver !== undefined) {
            if (typeof receiver?.name !== 'string' || !receiver.name.trim() || receiver.name.length > 80 ||
                /[\x00-\x1f]/.test(receiver.name) || typeof receiver.phone !== 'string' ||
                !/^[6-9]\d{9}$/.test(receiver.phone)) fail(400, 'Enter a recipient name and valid 10-digit mobile number');
            recipient = { name: receiver.name.trim(), phone: receiver.phone };
        }
        requestHash = crypto.createHash('sha256').update(JSON.stringify({ shopId, items: normalizedItems,
            location, address: deliveryLocation.address.trim(), instructions: instructions.trim(), phone: customerPhone || '',
            recipient,
            ...(confirmedTotal !== undefined ? { expectedTotal: confirmedTotal } : {}) })).digest('hex');
        if (idempotencyKey) {
            const existing = await Order.findOne({ customerId: req.user._id, idempotencyKey });
            if (existing) {
                if (existing.requestHash !== requestHash) fail(409, 'This request key was already used for a different order');
                return res.status(200).json(existing);
            }
        }

        const result = await mongoose.connection.transaction(async session => {
            if (idempotencyKey) {
                const existing = await Order.findOne({ customerId: req.user._id, idempotencyKey }).session(session);
                if (existing) {
                    if (existing.requestHash !== requestHash) fail(409, 'This request key was already used for a different order');
                    return { order: existing, created: false };
                }
            }
            // A write lock also serializes checkout against shop suspension/archive.
            const shop = await Shop.findOneAndUpdate({ _id: shopId, isOpen: true, isActive: { $ne: false }, archivedAt: null },
                { $inc: { __v: 1 } }, { returnDocument: 'after', session }).lean();
            if (!shop) fail(400, 'This shop is not accepting orders right now');
            const quote = calculateDeliveryQuote(shop, location.lat, location.lng);
            const products = await Product.find({ _id: { $in: [...normalized.keys()] }, shopId,
                inStock: true, approvalStatus: 'approved', isHidden: { $ne: true } }).session(session).lean();
            const priced = priceOrderItems(normalized, products);
            const subtotal = priced.subtotal;
            const verifiedItems = priced.items.map(({ productId, quantity, name, price }) => ({ productId, quantity, name, price }));
            if (subtotal < toPaise(shop.deliverySettings?.minOrderAmount ?? 0)) fail(400, `Minimum item total for this shop is Rs ${shop.deliverySettings.minOrderAmount}`);
            if (confirmedTotal !== undefined && confirmedTotal !== subtotal + toPaise(quote.deliveryFee)) fail(409, 'Prices or delivery charges changed. Review the refreshed total before placing your order.');
            const customer = await User.findByIdAndUpdate(req.user._id, { $inc: { __v: 1 } }, { session, returnDocument: 'after' });
            if (!customer) fail(401, 'Please sign in again');
            if (!customer.phone) {
                if (typeof customerPhone !== 'string' || !/^\d{10}$/.test(customerPhone)) fail(400, 'A valid 10-digit phone number is required');
                customer.phone = customerPhone;
                await customer.save({ session });
            }
            const [order] = await Order.create([{
                customerId: req.user._id, shopId, items: verifiedItems, recipient,
                totalAmount: (subtotal + toPaise(quote.deliveryFee)) / 100,
                deliveryFee: quote.deliveryFee,
                deliveryLocation: { ...location, address: deliveryLocation.address.trim() },
                instructions: instructions.trim(), deliveryOtp: crypto.randomInt(1000, 10000).toString(),
                idempotencyKey, requestHash
            }], { session });
            return { order, created: true, vendorId: shop.vendorId };
        });
        if (result.created && result.vendorId) {
            sendAndSaveNotification([result.vendorId], 'New Order Received!',
                `Amount: Rs ${result.order.totalAmount}. Please review and accept.`,
                { actionUrl: '/vendor/orders', route: '/vendor/orders', type: 'order',
                    androidOptions: { channelId: 'new-orders-v2', sound: 'ringtone' } });
        }
        return res.status(result.created ? 201 : 200).json(result.order);
    } catch (error) {
        if (error.code === 11000 && idempotencyKey) {
            const existing = await Order.findOne({ customerId: req.user._id, idempotencyKey });
            if (existing) {
                if (existing.requestHash !== requestHash) return res.status(409).json({ message: 'This request key was already used for a different order' });
                return res.status(200).json(existing);
            }
        }
        return sendError(res, error);
    }
};

const cancelOrder = async (req, res) => {
    try {
        if (!validId(req.params.id)) fail(400, 'Invalid order ID');
        const order = await Order.findOneAndUpdate({ _id: req.params.id, customerId: req.user._id, status: 'pending' },
            { $set: { status: 'cancelled' } }, { returnDocument: 'after', runValidators: true });
        if (!order) fail(409, 'This order is no longer pending or cannot be cancelled by this account');
        try {
            const shop = await Shop.findById(order.shopId).select('vendorId').lean();
            if (shop?.vendorId) sendAndSaveNotification([shop.vendorId], 'Order Cancelled', 'A pending order was cancelled by the customer.',
                { actionUrl: '/vendor/orders', route: '/vendor/orders', type: 'order' });
        } catch (error) { console.error('[Cancellation notification]', error.name); }
        return res.status(200).json({ message: 'Order cancelled successfully', order });
    } catch (error) { return sendError(res, error); }
};

const listOrders = async (filter, query, customer) => {
    const { page, limit } = pagination(query);
    const rows = Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit);
    if (customer) rows.populate({ path: 'shopId', select: 'name address image vendorId', populate: { path: 'vendorId', select: 'phone' } });
    else rows.select('-deliveryOtp -otpAttempts -otpLockedUntil -idempotencyKey -requestHash').populate('customerId', 'name phone');
    rows.populate('items.productId', 'image');
    const [orders, total] = await Promise.all([rows.lean(), Order.countDocuments(filter)]);
    return { orders, pagination: { total, page, limit, pages: Math.ceil(total / limit) } };
};

const applyFilters = (filter, query, timezone = 'Asia/Kolkata') => {
    if (query.status === 'active') filter.status = { $in: ACTIVE_STATUSES };
    else if (query.status && query.status !== 'all') {
        if (!Object.hasOwn(TRANSITIONS, query.status)) fail(400, 'Invalid status value');
        filter.status = query.status;
    }
    if (query.date) filter.createdAt = dayRange(query.date, timezone);
    else if (query.from || query.to) {
        filter.createdAt = {};
        if (query.from) filter.createdAt.$gte = dayRange(query.from, timezone).$gte;
        if (query.to) filter.createdAt.$lt = dayRange(query.to, timezone).$lt;
    }
};

const getCustomerOrders = async (req, res) => {
    try {
        const filter = { customerId: req.user._id };
        applyFilters(filter, req.query);
        return res.status(200).json(await listOrders(filter, req.query, true));
    } catch (error) { return sendError(res, error); }
};

const getVendorOrders = async (req, res) => {
  try {
    const shop = await Shop.findOne({
      vendorId: req.user._id,
      archivedAt: null,
    }).lean();
    if (!shop) fail(404, "You do not have a shop");
    const filter = { shopId: shop._id };
    applyFilters(
      filter,
      {
        ...req.query,
        status: req.query.status === "history" ? "all" : req.query.status,
      },
      shop.autoSchedule?.timezone || "Asia/Kolkata",
    );
    if (req.query.status === "history")
      filter.status = { $in: ["delivered", "cancelled"] };
    if (req.query.search) {
      const search = req.query.search;
      if (typeof search !== "string" || search.length > 100)
        fail(400, "Search query is too long");
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const users = await User.find({
        $or: [
          { name: new RegExp(escaped, "i") },
          { phone: new RegExp(escaped, "i") },
        ],
      })
        .select("_id")
        .limit(1000)
        .lean();
      filter.$or = [{ customerId: { $in: users.map((user) => user._id) } },
        { 'recipient.name': new RegExp(escaped, 'i') }, { 'recipient.phone': new RegExp(escaped, 'i') }];
      if (validId(search)) filter.$or.push({ _id: search });
    }
    return res.status(200).json(await listOrders(filter, req.query, false));
  } catch (error) {
    return sendError(res, error);
  }
};

const updateOrderStatus = async (req, res) => {
    try {
        const { status, deliveryOtp } = req.body || {};
        if (!validId(req.params.id)) fail(400, 'Invalid order ID');
        if (!Object.hasOwn(TRANSITIONS, status)) fail(400, 'Invalid status value');
        const result = await mongoose.connection.transaction(async session => {
            const shop = await Shop.findOne({ vendorId: req.user._id, archivedAt: null }).session(session).lean();
            if (!shop) fail(403, 'You do not have a shop');
            const order = await Order.findOne({ _id: req.params.id, shopId: shop._id }).session(session);
            if (!order) fail(404, 'Order not found');
            if (!TRANSITIONS[order.status]?.includes(status)) fail(409, `Cannot transition from '${order.status}' to '${status}'`);
            if (status === 'delivered') {
                const now = new Date();
                if (order.otpLockedUntil && order.otpLockedUntil > now) return { statusCode: 429, message: 'Too many incorrect PIN attempts. Please wait 15 minutes.' };
                const provided = String(deliveryOtp ?? '');
                if (!/^\d{4}$/.test(provided)) fail(400, 'Enter the 4-digit delivery PIN');
                const expected = String(order.deliveryOtp || '');
                const matches = expected.length === provided.length && crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
                if (!matches) {
                    const expired = order.otpLockedUntil && order.otpLockedUntil <= now;
                    order.otpAttempts = (expired ? 0 : order.otpAttempts || 0) + 1;
                    if (order.otpAttempts >= 5) order.otpLockedUntil = new Date(now.getTime() + 15 * 60 * 1000);
                    await order.save({ session });
                    // Return instead of throwing so the failed attempt is committed.
                    return { statusCode: 400, message: 'Incorrect PIN. Please ask the customer for the correct PIN.' };
                }
                order.otpAttempts = 0;
                order.otpLockedUntil = null;
                if (order.items.length) await Product.bulkWrite(order.items.map(item => ({ updateOne: {
                    filter: { _id: item.productId }, update: { $inc: { salesCount: item.quantity } }
                } })), { session });
            }
            order.status = status;
            await order.save({ session });
            return { order };
        });
        if (result.statusCode) return res.status(result.statusCode).json({ message: result.message });
        const messages = { accepted: 'Your order has been accepted by the store.', preparing: 'Your order is being prepared.',
            out_for_delivery: 'Your order is out for delivery. Please keep your delivery PIN ready.',
            delivered: 'Your order has been delivered. Thank you!', cancelled: 'Your order was cancelled.' };
        sendAndSaveNotification([result.order.customerId], 'Order Update', messages[status],
            { actionUrl: '/profile/orders', route: '/orders', type: 'order' });
        return res.status(200).json(safeVendorOrder(result.order));
    } catch (error) { return sendError(res, error); }
};

const getAllOrdersForAdmin = async (req, res) => {
    try {
        const date = req.query.date === 'all' ? null : req.query.date || moment.tz('Asia/Kolkata').format('YYYY-MM-DD');
        const baseFilter = date ? { createdAt: dayRange(date) } : {};
        if (req.query.shopId) {
            if (!validId(req.query.shopId)) fail(400, 'Invalid shop ID');
            baseFilter.shopId = new mongoose.Types.ObjectId(req.query.shopId);
        }
        if (req.query.search) {
            if (typeof req.query.search !== 'string' || req.query.search.length > 100) fail(400, 'Search query is too long');
            const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const pattern = new RegExp(escaped, 'i');
            const [customers, shops] = await Promise.all([
                User.find({ $or: [{ name: pattern }, { phone: pattern }] }).select('_id').limit(1000).lean(),
                Shop.find({ name: pattern }).select('_id').limit(1000).lean()
            ]);
            baseFilter.$or = [{ customerId: { $in: customers.map(row => row._id) } }, { shopId: { $in: shops.map(row => row._id) } }];
            if (validId(req.query.search)) baseFilter.$or.push({ _id: new mongoose.Types.ObjectId(req.query.search) });
        }
        const filter = { ...baseFilter };
        applyFilters(filter, { status: req.query.status });
        const { page, limit } = pagination(req.query);
        const paginated = req.query.paginated === 'true';
        const rows = Order.find(filter).select('-deliveryOtp -otpAttempts -otpLockedUntil -idempotencyKey -requestHash')
            .populate('shopId', 'name vendorId address isActive').populate('items.productId', 'image')
            .populate('customerId', 'name phone').sort({ createdAt: -1, _id: -1 });
        if (!paginated) return res.status(200).json(await rows.limit(500).lean());
        const [orders, total, counts] = await Promise.all([
            rows.skip((page - 1) * limit).limit(limit).lean().then(withVendorPhones),
            Order.countDocuments(filter),
            Order.aggregate([{ $match: baseFilter }, { $group: { _id: '$status', count: { $sum: 1 } } }])
        ]);
        const statuses = Object.fromEntries(counts.map(row => [row._id, row.count]));
        res.set('Cache-Control', 'private, no-store');
        return res.json({ orders, pagination: { total, page, limit, pages: Math.ceil(total / limit) },
            summary: { total: counts.reduce((sum, row) => sum + row.count, 0), pending: statuses.pending || 0,
                active: ACTIVE_STATUSES.reduce((sum, status) => sum + (statuses[status] || 0), 0),
                delivered: statuses.delivered || 0, cancelled: statuses.cancelled || 0 },
            date, timezone: 'Asia/Kolkata' });
    } catch (error) { return sendError(res, error); }
};

const getActiveOrder = async (req, res) => {
    try {
        const order = await Order.findOne({ customerId: req.user._id, status: { $in: ACTIVE_STATUSES } })
            .select('-requestHash -idempotencyKey').sort({ createdAt: -1, _id: -1 })
            .populate('shopId', 'name image address category isOpen').lean();
        return res.status(200).json(order);
    } catch (error) { return sendError(res, error); }
};

const getVendorStats = async (req, res) => {
  try {
    const shop = await Shop.findOne({
      vendorId: req.user._id,
      archivedAt: null,
    }).lean();
    if (!shop) fail(404, "You do not have a shop");
    const timezone = shop.autoSchedule?.timezone || "Asia/Kolkata";
    const date = moment.tz(timezone).format("YYYY-MM-DD");
    const [revenue, orderCounts, catalogCounts] = await Promise.all([
      Order.aggregate([
        {
          $match: {
            shopId: shop._id,
            status: "delivered",
            createdAt: dayRange(date, timezone),
          },
        },
        { $group: { _id: null, total: { $sum: "$totalAmount" } } },
      ]),
      Order.aggregate([
        { $match: { shopId: shop._id, status: { $in: ACTIVE_STATUSES } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Product.aggregate([
        { $match: { shopId: shop._id } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            pending: {
              $sum: { $cond: [{ $eq: ["$approvalStatus", "pending"] }, 1, 0] },
            },
            rejected: {
              $sum: { $cond: [{ $eq: ["$approvalStatus", "rejected"] }, 1, 0] },
            },
            outOfStock: {
              $sum: { $cond: [{ $eq: ["$inStock", false] }, 1, 0] },
            },
            hidden: { $sum: { $cond: ["$isHidden", 1, 0] } },
          },
        },
      ]),
    ]);
    res.set("Cache-Control", "no-store");
    return res
      .status(200)
      .json({
        liveOrders: orderCounts.reduce((sum, row) => sum + row.count, 0),
        totalProducts: catalogCounts[0]?.total || 0,
        todayRevenue: revenue[0]?.total || 0,
        timezone,
        date,
        orders: Object.fromEntries(
          orderCounts.map((row) => [row._id, row.count]),
        ),
        catalog: catalogCounts[0] || {
          pending: 0,
          rejected: 0,
          outOfStock: 0,
          hidden: 0,
        },
      });
  } catch (error) {
    return sendError(res, error);
  }
};

module.exports = { placeOrder, getCustomerOrders, getVendorOrders, getVendorStats, updateOrderStatus, cancelOrder, getAllOrdersForAdmin, getActiveOrder };
