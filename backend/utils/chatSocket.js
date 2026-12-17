const ChatSession = require('../models/ChatSession');
const ChatMessage = require('../models/ChatMessage');
const { currentSocketUser } = require('../middleware/socketAuth');
const { validId } = require('./marketplace');

// Keep room authorization shared by the production server and isolated socket tests.
const registerChatSocket = (io, socket) => {
    socket.join(`user:${socket.user._id}`);
    const timers = [];
    socket.once('disconnect', () =>
        timers.forEach((timer) => clearTimeout(timer)),
    );
    const check = () =>
        currentSocketUser(socket).catch(() => {
            socket.disconnect(true);
            return false;
        });
    timers.push(setInterval(check, 60000));
    if (socket.authExpiresAt) {
        const delay = socket.authExpiresAt - Date.now();
        if (delay <= 0) socket.disconnect(true);
        else if (delay <= 2147483647)
            timers.push(setTimeout(() => socket.disconnect(true), delay));
    }
    const member = async (sessionId) => {
        if (!validId(sessionId) || !(await check())) return null;
        return ChatSession.findOne({
            _id: sessionId,
            $or: [{ buyerId: socket.user._id }, { sellerId: socket.user._id }],
        });
    };
    socket.on('join_room', async (sessionId) => {
        try {
            if (await member(sessionId) && !socket.disconnected) await socket.join(sessionId);
        } catch {
            console.error('[Chat] Room join failed');
        }
    });
    socket.on('leave_room', (sessionId) => {
        if (validId(sessionId)) socket.leave(sessionId);
    });
    socket.on('mark_as_read', async (data) => {
        try {
            if (
                !data ||
                !Array.isArray(data.messageIds) ||
                !data.messageIds.length ||
                data.messageIds.length > 100 ||
                data.messageIds.some((id) => !validId(id))
            )
                return;
            if (!(await member(data.sessionId))) return;
            const ids = (
                await ChatMessage.find({
                    _id: { $in: data.messageIds },
                    sessionId: data.sessionId,
                    senderId: { $ne: socket.user._id },
                })
                    .select('_id')
                    .lean()
            ).map((row) => row._id);
            await ChatMessage.updateMany(
                { _id: { $in: ids } },
                { $set: { isRead: true } },
            );
            socket.to(data.sessionId).emit('messages_read', ids.map(String));
        } catch {
            console.error('[Chat] Read receipt failed');
        }
    });
};
module.exports = { registerChatSocket };
