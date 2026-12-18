const User = require('../models/User');

// Keep the existing shopId.vendorId shape and resolve all vendor contacts in one query.
async function withVendorPhones(orders) {
    const ids = [...new Set(orders.map(order => order.shopId?.vendorId?.toString()).filter(Boolean))];
    if (!ids.length) return orders;
    const vendors = await User.find({ _id: { $in: ids }, role: 'vendor' }).select('phone').lean();
    const phones = new Map(vendors.map(vendor => [String(vendor._id), vendor.phone]));
    return orders.map(order => ({
        ...order,
        vendorPhone: phones.get(String(order.shopId?.vendorId)) || null,
    }));
}

module.exports = withVendorPhones;
