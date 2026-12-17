const mongoose = require('mongoose');
const ChatSession = require('../models/ChatSession');
const ChatMessage = require('../models/ChatMessage');
const LiveBazarItem = require('../models/LiveBazarItem');
const User = require('../models/User');
const { sendAndSaveNotification } = require('../utils/notificationService');
const {
    fail,
    validId,
    pagination,
    requestId,
    sendError,
} = require('../utils/marketplace');

const memberFilter = (id) => ({ $or: [{ buyerId: id }, { sellerId: id }] });
const populate = (query) =>
    query
        .populate('buyerId sellerId', 'name profilePic')
        .populate('itemId', 'title image status expiresAt');
const ownedSession = async (userId, sessionId) => {
    if (!validId(sessionId)) fail(400, 'Invalid conversation ID');
    const session = await ChatSession.findOne({
        _id: sessionId,
        ...memberFilter(userId),
    });
    if (!session) fail(404, 'Conversation not found');
    return session;
};
const emit = (req, room, event, data) => {
    try {
        req.app.get('socketio')?.to(String(room)).emit(event, data);
    } catch {
        console.error('[Chat] Realtime delivery unavailable');
    }
};
const getChatSessions = async (req, res) => {
    try {
        const { page, limit } = pagination(req.query),
            paginated = req.query.paginated === 'true';
        const filter = memberFilter(req.user._id);
        const [sessions, total] = await Promise.all([
            populate(
                ChatSession.find(filter)
                    .sort({ updatedAt: -1, _id: -1 })
                    .skip(paginated ? (page - 1) * limit : 0)
                    .limit(paginated ? limit : 100),
            ).lean(),
            paginated ? ChatSession.countDocuments(filter) : 0,
        ]);
        const counts = await ChatMessage.aggregate([
            {
                $match: {
                    sessionId: { $in: sessions.map((session) => session._id) },
                    senderId: { $ne: req.user._id },
                    isRead: false,
                },
            },
            { $group: { _id: '$sessionId', count: { $sum: 1 } } },
        ]);
        const countMap = new Map(
            counts.map((row) => [String(row._id), row.count]),
        );
        const rows = sessions.map((session) => ({
            ...session,
            unreadCount: countMap.get(String(session._id)) || 0,
        }));
        return res.json(
            paginated
                ? {
                      sessions: rows,
                      pagination: {
                          page,
                          limit,
                          total,
                          pages: Math.ceil(total / limit),
                      },
                  }
                : rows,
        );
    } catch (error) {
        return sendError(res, error);
    }
};
const getSession = async (req, res) => {
    try {
        await ownedSession(req.user._id, req.params.sessionId);
        return res.json(
            await populate(ChatSession.findById(req.params.sessionId)).lean(),
        );
    } catch (error) {
        return sendError(res, error);
    }
};
const startSession = async (req, res) => {
    try {
        const { itemId, sellerId } = req.body || {};
        if (!validId(itemId) || (sellerId !== undefined && !validId(sellerId)))
            fail(400, 'Choose a valid listing');
        const session = await mongoose.connection.transaction(
            async (transaction) => {
                if (
                    !(await User.findByIdAndUpdate(
                        req.user._id,
                        { $inc: { __v: 1 } },
                        { session: transaction },
                    ))
                )
                    fail(401, 'Please sign in again');
                const item = await LiveBazarItem.findOneAndUpdate(
                    {
                        _id: itemId,
                        status: 'active',
                        expiresAt: { $gt: new Date() },
                    },
                    { $inc: { __v: 1 } },
                    { session: transaction, returnDocument: 'after' },
                );
                if (!item)
                    fail(410, 'This listing is sold, expired or unavailable');
                if (String(item.userId) === String(req.user._id))
                    fail(400, 'You cannot message your own listing');
                if (sellerId && sellerId !== String(item.userId))
                    fail(400, 'Seller does not match this listing');
                if (
                    !(await User.exists({ _id: item.userId }).session(
                        transaction,
                    ))
                )
                    fail(410, 'The seller account is unavailable');
                return ChatSession.findOneAndUpdate(
                    { buyerId: req.user._id, sellerId: item.userId, itemId },
                    {
                        $setOnInsert: {
                            listingSnapshot: {
                                title: item.title,
                                image: item.image,
                            },
                        },
                    },
                    {
                        upsert: true,
                        returnDocument: 'after',
                        session: transaction,
                        runValidators: true,
                    },
                );
            },
        );
        return res.json(session);
    } catch (error) {
        return sendError(res, error);
    }
};
const getMessages = async (req, res) => {
    try {
        await ownedSession(req.user._id, req.params.sessionId);
        const { page, limit } = pagination(req.query);
        const filter = { sessionId: req.params.sessionId };
        if (req.query.before) {
            let cursor;
            try {
                if (
                    typeof req.query.before !== 'string' ||
                    req.query.before.length > 200
                )
                    throw new Error();
                cursor = JSON.parse(
                    Buffer.from(req.query.before, 'base64url').toString(),
                );
            } catch {
                fail(400, 'Invalid message cursor');
            }
            if (
                !validId(cursor?.id) ||
                !Number.isFinite(new Date(cursor?.date).getTime())
            )
                fail(400, 'Invalid message cursor');
            const date = new Date(cursor.date);
            filter.$or = [
                { createdAt: { $lt: date } },
                {
                    createdAt: date,
                    _id: { $lt: new mongoose.Types.ObjectId(cursor.id) },
                },
            ];
        }
        const found = await ChatMessage.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip(req.query.before ? 0 : (page - 1) * limit)
            .limit(limit + 1)
            .lean();
        const hasMore = found.length > limit;
        const messages = found.slice(0, limit);
        const unreadIds = messages
            .filter(
                (message) =>
                    String(message.senderId) !== String(req.user._id) &&
                    !message.isRead,
            )
            .map((message) => message._id);
        if (unreadIds.length) {
            await ChatMessage.updateMany(
                {
                    _id: { $in: unreadIds },
                    sessionId: req.params.sessionId,
                    senderId: { $ne: req.user._id },
                },
                { $set: { isRead: true } },
            );
            emit(
                req,
                req.params.sessionId,
                'messages_read',
                unreadIds.map(String),
            );
            for (const message of messages)
                if (unreadIds.some((id) => String(id) === String(message._id)))
                    message.isRead = true;
        }
        const last = messages.at(-1);
        return res.json({
            messages: messages.reverse(),
            nextCursor: hasMore ? page + 1 : null,
            nextBefore:
                hasMore && last
                    ? Buffer.from(
                          JSON.stringify({
                              id: String(last._id),
                              date: last.createdAt.toISOString(),
                          }),
                      ).toString('base64url')
                    : null,
        });
    } catch (error) {
        return sendError(res, error);
    }
};
const readMessages = async (req, res) => {
    try {
        await ownedSession(req.user._id, req.params.sessionId);
        const ids = req.body?.messageIds;
        if (
            !Array.isArray(ids) ||
            !ids.length ||
            ids.length > 100 ||
            ids.some((id) => !validId(id))
        )
            fail(400, 'Choose valid messages to mark as read');
        const ownedIds = (
            await ChatMessage.find({
                _id: { $in: ids },
                sessionId: req.params.sessionId,
                senderId: { $ne: req.user._id },
            })
                .select('_id')
                .lean()
        ).map((row) => row._id);
        await ChatMessage.updateMany(
            { _id: { $in: ownedIds } },
            { $set: { isRead: true } },
        );
        emit(req, req.params.sessionId, 'messages_read', ownedIds.map(String));
        return res.json({ messageIds: ownedIds });
    } catch (error) {
        return sendError(res, error);
    }
};
const sendMessage = async (req, res) => {
    try {
        const { text, clientMessageId: rawId } = req.body || {};
        if (
            !validId(req.params.sessionId) ||
            typeof text !== 'string' ||
            !text.trim() ||
            text.length > 4000
        )
            fail(400, 'Enter a message up to 4000 characters');
        const clientMessageId = requestId(rawId);
        const result = await mongoose.connection.transaction(
            async (transaction) => {
                if (
                    !(await User.findByIdAndUpdate(
                        req.user._id,
                        { $inc: { __v: 1 } },
                        { session: transaction },
                    ))
                )
                    fail(401, 'Please sign in again');
                const session = await ChatSession.findOneAndUpdate(
                    {
                        _id: req.params.sessionId,
                        ...memberFilter(req.user._id),
                    },
                    { $inc: { __v: 1 } },
                    { session: transaction, returnDocument: 'after' },
                );
                if (!session) fail(404, 'Conversation not found');
                const recipientId =
                    String(session.buyerId) === String(req.user._id)
                        ? session.sellerId
                        : session.buyerId;
                if (
                    !(await User.exists({ _id: recipientId }).session(
                        transaction,
                    ))
                )
                    fail(410, 'The other account is unavailable');
                if (clientMessageId) {
                    const existing = await ChatMessage.findOne({
                        sessionId: session._id,
                        senderId: req.user._id,
                        clientMessageId,
                    }).session(transaction);
                    if (existing) {
                        if (existing.text !== text.trim())
                            fail(
                                409,
                                'Retry this message without changing its contents',
                            );
                        return { message: existing, created: false };
                    }
                }
                const [message] = await ChatMessage.create(
                    [
                        {
                            sessionId: session._id,
                            senderId: req.user._id,
                            text: text.trim(),
                            clientMessageId,
                        },
                    ],
                    { session: transaction },
                );
                session.lastMessage = message.text;
                await session.save({ session: transaction });
                return { message, recipientId, created: true };
            },
        );
        if (result.created) {
            emit(req, req.params.sessionId, 'receive_message', result.message);
            for (const id of [req.user._id, result.recipientId])
                emit(req, `user:${id}`, 'chat_updated', {
                    sessionId: req.params.sessionId,
                });
            try {
                void Promise.resolve(
                    sendAndSaveNotification(
                        [result.recipientId],
                        `New Message from ${Array.from(req.user.name || 'a neighbour').slice(0, 60).join('')}`,
                        Array.from(result.message.text).slice(0, 160).join(''),
                        {
                            route: `/chat/${req.params.sessionId}`,
                            actionUrl: `/chat/${req.params.sessionId}`,
                            type: 'chat',
                        },
                    ),
                ).catch(() => {});
            } catch {
                /* The message is already committed. */
            }
        }
        return res.status(result.created ? 201 : 200).json(result.message);
    } catch (error) {
        return sendError(res, error);
    }
};
const getUnreadCount = async (req, res) => {
    try {
        const sessions = await ChatSession.find(memberFilter(req.user._id))
            .select('_id')
            .lean();
        const count = await ChatMessage.countDocuments({
            sessionId: { $in: sessions.map((session) => session._id) },
            senderId: { $ne: req.user._id },
            isRead: false,
        });
        return res.json({ count });
    } catch (error) {
        return sendError(res, error);
    }
};
module.exports = {
    getChatSessions,
    getSession,
    startSession,
    getMessages,
    readMessages,
    sendMessage,
    getUnreadCount,
};
