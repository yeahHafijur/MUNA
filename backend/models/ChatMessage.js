const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema({
    sessionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ChatSession',
        required: true
    },
    senderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    text: {
        type: String,
        required: true,
        trim: true
    },
    isRead: {
        type: Boolean,
        default: false
    },
    clientMessageId: { type: String, maxlength: 128 }
}, { timestamps: true });

// Optimize query for fetching messages by session
chatMessageSchema.index({ sessionId: 1, createdAt: -1, _id: -1 });
chatMessageSchema.index({ sessionId: 1, senderId: 1, clientMessageId: 1 }, { unique: true, partialFilterExpression: { clientMessageId: { $type: 'string' } } });
chatMessageSchema.index({ sessionId: 1, isRead: 1, senderId: 1 });

module.exports = mongoose.model('ChatMessage', chatMessageSchema);
