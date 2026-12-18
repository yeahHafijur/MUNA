const mongoose = require('mongoose');

const schema = new mongoose.Schema({
    shopId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Shop' },
    vendorId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    customerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    comment: { type: String, trim: true, maxlength: 500, default: '' },
}, { timestamps: true });

schema.index({ shopId: 1, vendorId: 1, customerId: 1 }, { unique: true });
schema.index({ shopId: 1, vendorId: 1, updatedAt: -1, _id: -1 });
module.exports = mongoose.model('VendorFeedback', schema);
