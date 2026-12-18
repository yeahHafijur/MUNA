const mongoose = require('mongoose');
const Feedback = require('../models/VendorFeedback');
const Shop = require('../models/Shop');
const Order = require('../models/Order');
const User = require('../models/User');

const fields = 'rating comment updatedAt -_id';

async function vendorFeedback(req, res) {
    const { id } = req.params;
    if (!mongoose.isObjectIdOrHexString(id)) return res.status(400).json({ message: 'Invalid shop' });
    const owner = req.user.role === 'vendor';
    const shop = await Shop.findOne({
        _id: id, archivedAt: null,
        ...(owner ? { vendorId: req.user._id } : { isActive: { $ne: false } }),
    }).select('vendorId').lean();
    if (!shop) return res.status(404).json({ message: 'Shop unavailable' });
    const scope = { shopId: shop._id, vendorId: shop.vendorId };
    if (owner) {
        const page = Number(req.query.page ?? 1);
        if (!Number.isInteger(page) || page < 1 || page > 10000)
            return res.status(400).json({ message: 'Invalid page' });
        const entries = await Feedback.find(scope).select(fields)
            .sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * 10).limit(11).lean();
        return res.json({ entries: entries.slice(0, 10), hasMore: entries.length > 10 });
    }
    const customerId = req.user._id;
    const eligible = await Order.exists({ customerId, shopId: id, status: 'delivered' });
    const filter = { ...scope, customerId };
    if (req.method === 'GET') {
        const feedback = eligible ? await Feedback.findOne(filter).select(fields).lean() : null;
        return res.json({ eligible: !!eligible, feedback });
    }
    if (!eligible) return res.status(403).json({ message: 'Feedback opens after your first delivered order from this shop.' });
    const { rating, comment = '' } = req.body || {};
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 ||
        typeof comment !== 'string' || comment.length > 500 ||
        Object.keys(req.body).some(key => !['rating', 'comment'].includes(key))) {
        return res.status(400).json({ message: 'Choose 1–5 stars and use up to 500 characters.' });
    }
    // Serialize with account deletion so private comments cannot outlive the author.
    const saved = await mongoose.connection.transaction(async session => {
        const user = await User.updateOne({ _id: customerId, role: 'customer' }, { $inc: { __v: 1 } }, { session });
        if (!user.matchedCount) return null;
        return Feedback.findOneAndUpdate(filter, { $set: { rating, comment: comment.trim() } },
            { upsert: true, returnDocument: 'after', runValidators: true, session }).select(fields).lean();
    });
    if (!saved) return res.status(403).json({ message: 'Customer account required' });
    return res.json({ eligible: true, feedback: saved });
}

module.exports = vendorFeedback;
