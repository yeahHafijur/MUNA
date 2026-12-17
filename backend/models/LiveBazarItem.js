const mongoose = require('mongoose');

const liveBazarSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    price: {
        type: Number,
        required: true,
        min: 0.01
    },
    image: {
        type: String,
        required: true
    },
    description: {
        type: String,
        trim: true
    },
    area: { type: String, trim: true, maxlength: 120, default: '' },
    clientRequestId: { type: String, select: false },
    requestHash: { type: String, select: false },
    imagePublicId: { type: String, select: false },
    location: {
        type: {
            type: String,
            enum: ['Point'],
            default: 'Point'
        },
        coordinates: {
            type: [Number], // [longitude, latitude]
            required: true
        }
    },
    expiresAt: {
        type: Date,
        required: true
    },
    status: {
        type: String,
        enum: ['active', 'soldout'],
        default: 'active'
    }
}, { timestamps: true });

// Index for geo-spatial queries
liveBazarSchema.index({ location: '2dsphere' });
// TTL index to automatically delete items when they expire
liveBazarSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
liveBazarSchema.index({ userId: 1, createdAt: -1 });
liveBazarSchema.index({ userId: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });

module.exports = mongoose.model('LiveBazarItem', liveBazarSchema);
