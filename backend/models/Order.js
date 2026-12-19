const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
    // 1. Order kisne kiya?
    recipient: {
        type: new mongoose.Schema({
            name: { type: String, required: true, trim: true, maxlength: 80 },
            phone: { type: String, required: true, match: /^[6-9]\d{9}$/ },
        }, { _id: false }),
        default: undefined,
    },
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    // 2. Kis dukan se kiya? (Single Shop rule ke liye zaruri hai)
    shopId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Shop',
        required: true,
        index: true
    },
    idempotencyKey: { type: String, maxlength: 128 },
    requestHash: { type: String },
    // 3. Kya kya order kiya? (Items ka array)
    items: [
        {
            productId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Product',
                required: true
            },
            name: { type: String, required: true },
            price: { type: Number, required: true, min: 0 },
            quantity: { type: Number, required: true, min: 1, max: 50, validate: Number.isInteger }
        }
    ],
    // 4. Total bill kitna hua?
    totalAmount: {
        type: Number,
        min: 0,
        required: true
    },
    // Delivery fee separate tracking ke liye
    deliveryFee: {
        type: Number,
        min: 0,
        default: 0
    },
    // 5. Delivery Location (Customer ka pata aur lat/lng)
    deliveryLocation: {
        address: { type: String, required: true },
        lat: { type: Number, required: true, min: -90, max: 90 },
        lng: { type: Number, required: true, min: -180, max: 180 }
    },
    // 6. Order ka current status kya hai?
    status: {
        type: String,
        enum: ['pending', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'],
        default: 'pending',
        index: true
    },
    // 7. Payment status
    paymentStatus: {
        type: String,
        enum: ['pending', 'paid', 'failed'],
        default: 'pending'
    },
    // 8. Customer Instructions
    instructions: {
        type: String,
        maxlength: 2000,
        default: ''
    },
    // Delivery Security PIN (OTP)
    deliveryOtp: {
        type: String,
        required: true
    },
    // Brute-force protection for the delivery PIN
    otpAttempts: {
        type: Number,
        default: 0
    },
    otpLockedUntil: {
        type: Date,
        default: null
    }
}, { timestamps: true });

orderSchema.index({ customerId: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ shopId: 1, status: 1, createdAt: -1, _id: -1 });
orderSchema.index({ customerId: 1, createdAt: -1, _id: -1 });
orderSchema.index({ customerId: 1, idempotencyKey: 1 }, {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } }
});

module.exports = mongoose.model('Order', orderSchema);
