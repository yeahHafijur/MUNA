const { describe, it, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { startDatabase } = require('./helpers/database');
process.env.JWT_SECRET = 'muna-isolated-market-tests';
const uploads = [],
    removed = [],
    pushes = [];
const media = {
    uploadStream: async () => {
        const key = 'fixture-' + uploads.length;
        uploads.push(key);
        return {
            secure_url: 'https://example.invalid/' + key + '.jpg',
            public_id: key,
        };
    },
    cloudinary: { uploader: { destroy: async (id) => removed.push(id) } },
};
const cloudPath = require.resolve('../utils/cloudinary');
require.cache[cloudPath] = {
    id: cloudPath,
    filename: cloudPath,
    loaded: true,
    exports: media,
};
const notifyPath = require.resolve('../utils/notificationService');
require.cache[notifyPath] = {
    id: notifyPath,
    filename: notifyPath,
    loaded: true,
    exports: {
        sendAndSaveNotification: async (...args) => pushes.push(args),
        removeFcmToken: async () => {},
    },
};
const User = require('../models/User');
const Item = require('../models/LiveBazarItem');
const Session = require('../models/ChatSession');
const Message = require('../models/ChatMessage');
const models = [User, Item, Session, Message];
let server, baseUrl, closeDatabase, seller, buyer, outsider, listing;
const request = async (user, path, method = 'GET', body) => {
    const token = user
        ? jwt.sign(
              { id: user.id, role: user.role, tv: user.tokenVersion },
              process.env.JWT_SECRET,
          )
        : null;
    const multipart = body instanceof FormData;
    const res = await fetch(baseUrl + path, {
        method,
        headers: {
            ...(!multipart ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body:
            body === undefined
                ? undefined
                : multipart
                  ? body
                  : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json(), headers: res.headers };
};
const form = (extra) => {
    const data = new FormData();
    for (const [key, value] of Object.entries({
        title: 'Fresh lemons',
        price: '25',
        description: 'Fresh harvest',
        longitude: '0',
        latitude: '0',
        durationHours: '24',
        ...extra,
    }))
        data.set(key, value);
    data.set(
        'image',
        new Blob([Buffer.from('89504e470d0a1a0a0000000000000000', 'hex')], {
            type: 'image/png',
        }),
        'listing.png',
    );
    return data;
};
const start = () =>
    request(buyer, '/api/chat/sessions', 'POST', {
        itemId: listing.id,
        sellerId: seller.id,
    });
const testSocket = (user) => {
    const handlers = new Map(),
        rooms = new Set(),
        emitted = [];
    const socket = {
        user,
        authExpiresAt: Date.now() + 60000,
        disconnected: false,
        rooms,
        emitted,
        join: (id) => rooms.add(id),
        leave: (id) => rooms.delete(id),
        on: (event, handler) => handlers.set(event, handler),
        once: (event, handler) => handlers.set(event, handler),
        to: (room) => ({
            emit: (event, ids) => emitted.push({ room, event, ids }),
        }),
        disconnect: () => {
            socket.disconnected = true;
            handlers.get('disconnect')?.();
        },
        dispatch: (event, data) => handlers.get(event)?.(data),
    };
    require('../utils/chatSocket').registerChatSocket({}, socket);
    return socket;
};
describe('Revived Daily Market and chat', { concurrency: false }, () => {
    before(async () => {
        closeDatabase = await startDatabase();
        await Promise.all(models.map((model) => model.init()));
        const app = express();
        app.use(express.json());
        app.use('/api/live-bazar', require('../routes/liveBazarRoutes'));
        app.use('/api/chat', require('../routes/chatRoutes'));
        app.use((error, req, res, next) =>
            res.status(400).json({ message: error.message }),
        );
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        baseUrl = 'http://127.0.0.1:' + server.address().port;
    });
    after(async () => {
        if (server) await new Promise((resolve) => server.close(resolve));
        if (closeDatabase) await closeDatabase();
    });
    beforeEach(async () => {
        assert.equal(mongoose.connection.name, 'muna_test');
        await Promise.all(models.map((model) => model.deleteMany({})));
        uploads.length = 0;
        removed.length = 0;
        pushes.length = 0;
        seller = await User.create({
            name: 'Seller',
            email: 'seller@example.invalid',
            phone: '9000000001',
        });
        buyer = await User.create({
            name: 'Buyer',
            email: 'buyer@example.invalid',
            phone: '9000000002',
        });
        outsider = await User.create({
            name: 'Outsider',
            email: 'outsider@example.invalid',
            phone: '9000000003',
        });
        listing = await Item.create({
            userId: seller.id,
            title: 'Fresh milk',
            price: 30,
            description: 'Local listing',
            image: 'https://example.invalid/listing.jpg',
            location: { type: 'Point', coordinates: [0.00012345, 0.00012345] },
            expiresAt: new Date(Date.now() + 86400000),
        });
    });
    it('returns a genuinely nearby, paginated feed and hides sold, expired and deleted-seller posts', async () => {
        await Item.create({
            ...listing.toObject(),
            _id: new mongoose.Types.ObjectId(),
            title: 'Far away',
            location: { type: 'Point', coordinates: [1, 1] },
        });
        await Item.create({
            ...listing.toObject(),
            _id: new mongoose.Types.ObjectId(),
            status: 'soldout',
        });
        await Item.create({
            ...listing.toObject(),
            _id: new mongoose.Types.ObjectId(),
            expiresAt: new Date(Date.now() - 10000),
        });
        const orphan = await Item.create({
            ...listing.toObject(),
            _id: new mongoose.Types.ObjectId(),
            userId: new mongoose.Types.ObjectId(),
        });
        const result = await request(
            null,
            '/api/live-bazar?lat=0&lng=0&paginated=true&limit=1',
        );
        assert.equal(result.status, 200);
        assert.equal(result.body.pagination.total, 1);
        assert.equal(result.body.items[0]._id, listing.id);
        assert.equal(
            (await request(null, '/api/live-bazar/' + orphan.id)).status,
            404,
        );
        assert.ok(
            Array.isArray(
                (await request(null, '/api/live-bazar?lat=0&lng=0')).body,
            ),
        );
    });
    it('does not expose seller phone, email, retry internals or precise public coordinates', async () => {
        const result = await request(null, '/api/live-bazar/' + listing.id);
        assert.equal(result.body.userId.phone, undefined);
        assert.equal(result.body.userId.email, undefined);
        assert.deepEqual(result.body.location.coordinates, [0, 0]);
        assert.equal(result.body.requestHash, undefined);
        assert.equal(result.headers.get('cache-control'), 'no-store');
    });
    it('validates location, radius and search without fake fallbacks', async () => {
        for (const query of [
            'lat=91&lng=0',
            'lat=&lng=0',
            'lat=0&lng=0&maxDistance=-1',
            'lat=0&lng=0&maxDistance=1000',
            'lat=0&lng=0&search=' + 'x'.repeat(101),
        ])
            assert.equal(
                (await request(null, '/api/live-bazar?' + query)).status,
                400,
            );
        assert.equal(
            (await request(null, '/api/live-bazar/bad-id')).status,
            400,
        );
    });
    it('accepts zero-coordinate uploads and safely replays concurrent listing retries', async () => {
        const result = await Promise.all([
            request(
                seller,
                '/api/live-bazar',
                'POST',
                form({ clientRequestId: 'repeat-listing-001' }),
            ),
            request(
                seller,
                '/api/live-bazar',
                'POST',
                form({ clientRequestId: 'repeat-listing-001' }),
            ),
        ]);
        assert.ok(
            result.every((response) => [200, 201].includes(response.status)),
        );
        assert.equal(
            await Item.countDocuments({
                clientRequestId: 'repeat-listing-001',
            }),
            1,
        );
        assert.equal(removed.length, Math.max(0, uploads.length - 1));
        assert.equal(
            (
                await request(
                    seller,
                    '/api/live-bazar',
                    'POST',
                    form({
                        price: '99',
                        clientRequestId: 'repeat-listing-001',
                    }),
                )
            ).status,
            409,
        );
    });
    it('rejects invalid posts before uploading and cleans up failed database writes', async () => {
        for (const fields of [
            { price: '-1' },
            { latitude: '91' },
            { durationHours: '1.5' },
            { title: ' ' },
        ])
            assert.equal(
                (await request(seller, '/api/live-bazar', 'POST', form(fields)))
                    .status,
                400,
            );
        assert.equal(uploads.length, 0);
        const spy = mock.method(Item, 'create', async () => {
            throw new Error('Injected failure');
        });
        try {
            assert.equal(
                (await request(seller, '/api/live-bazar', 'POST', form()))
                    .status,
                500,
            );
        } finally {
            spy.mock.restore();
        }
        assert.equal(removed.length, 1);
    });
    it('guards owner actions and cannot reopen expired listings', async () => {
        assert.equal((await request(null, '/api/live-bazar/me')).status, 401);
        assert.equal(
            (
                await request(
                    buyer,
                    '/api/live-bazar/' + listing.id + '/status',
                    'PUT',
                    { status: 'soldout' },
                )
            ).status,
            404,
        );
        assert.equal(
            (await request(buyer, '/api/live-bazar/' + listing.id, 'DELETE'))
                .status,
            404,
        );
        assert.equal(
            (
                await request(
                    seller,
                    '/api/live-bazar/' + listing.id + '/status',
                    'PUT',
                    { status: 'soldout' },
                )
            ).status,
            200,
        );
        assert.equal(
            (await request(null, '/api/live-bazar/' + listing.id)).status,
            404,
        );
        await Item.updateOne(
            { _id: listing.id },
            { expiresAt: new Date(Date.now() - 1000) },
        );
        assert.equal(
            (
                await request(
                    seller,
                    '/api/live-bazar/' + listing.id + '/status',
                    'PUT',
                    { status: 'active' },
                )
            ).status,
            404,
        );
    });
    it('derives the real seller and creates a single room under concurrent starts', async () => {
        assert.equal(
            (
                await request(buyer, '/api/chat/sessions', 'POST', {
                    itemId: listing.id,
                    sellerId: outsider.id,
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await request(seller, '/api/chat/sessions', 'POST', {
                    itemId: listing.id,
                })
            ).status,
            400,
        );
        const results = await Promise.all([start(), start()]);
        assert.ok(results.every((response) => response.status === 200));
        assert.equal(await Session.countDocuments(), 1);
        assert.equal(results[0].body._id, results[1].body._id);
        await Item.updateOne({ _id: listing.id }, { status: 'soldout' });
        assert.equal((await start()).status, 410);
    });
    it('enforces conversation membership on metadata, reads, sends and receipts', async () => {
        const room = (await start()).body;
        for (const [suffix, method, body] of [
            ['', 'GET'],
            ['/messages', 'GET'],
            ['/messages', 'POST', { text: 'Hi' }],
            [
                '/read',
                'PUT',
                { messageIds: [new mongoose.Types.ObjectId().toString()] },
            ],
        ])
            assert.equal(
                (
                    await request(
                        outsider,
                        '/api/chat/sessions/' + room._id + suffix,
                        method,
                        body,
                    )
                ).status,
                404,
            );
        assert.equal(
            (await request(buyer, '/api/chat/sessions/bad/messages')).status,
            400,
        );
    });
    it('sends once, updates the actual recipient notification and reports unread counts', async () => {
        const room = (await start()).body,
            path = '/api/chat/sessions/' + room._id + '/messages';
        const results = await Promise.all([
            request(buyer, path, 'POST', {
                text: ' Hello ',
                clientMessageId: 'message-retry-0001',
            }),
            request(buyer, path, 'POST', {
                text: ' Hello ',
                clientMessageId: 'message-retry-0001',
            }),
        ]);
        assert.ok(
            results.every((response) => [200, 201].includes(response.status)),
        );
        assert.equal(await Message.countDocuments(), 1);
        assert.equal(pushes.length, 1);
        assert.equal(String(pushes[0][0][0]), seller.id);
        assert.equal(
            (await request(seller, '/api/chat/unread-count')).body.count,
            1,
        );
        assert.equal(
            (await request(seller, '/api/chat/sessions?paginated=true')).body
                .sessions[0].unreadCount,
            1,
        );
        await request(seller, path);
        assert.equal(
            (await request(seller, '/api/chat/unread-count')).body.count,
            0,
        );
        assert.equal(
            (
                await request(buyer, path, 'POST', {
                    text: 'Changed',
                    clientMessageId: 'message-retry-0001',
                })
            ).status,
            409,
        );
        const longText = '\u0939'.repeat(4000);
        const longMessage = await request(buyer, path, 'POST', { text: longText });
        assert.equal(longMessage.status, 201);
        assert.equal(longMessage.body.text, longText);
        assert.equal(pushes.at(-1)[2], longText.slice(0, 160));
    });
    it('rolls back message creation when the session update fails', async () => {
        const room = (await start()).body;
        const spy = mock.method(Session.prototype, 'save', async () => {
            throw new Error('Injected failure');
        });
        try {
            assert.equal(
                (
                    await request(
                        buyer,
                        '/api/chat/sessions/' + room._id + '/messages',
                        'POST',
                        { text: 'Hello' },
                    )
                ).status,
                500,
            );
        } finally {
            spy.mock.restore();
        }
        assert.equal(await Message.countDocuments(), 0);
        assert.equal((await Session.findById(room._id)).lastMessage, '');
    });
    it('uses stable message cursors when new messages arrive during pagination', async () => {
        const room = (await start()).body;
        await Message.insertMany(
            Array.from({ length: 45 }, (_, index) => ({
                sessionId: room._id,
                senderId: buyer.id,
                text: 'Message ' + index,
                createdAt: new Date(Date.now() - (45 - index) * 1000),
            })),
        );
        const first = await request(
            buyer,
            '/api/chat/sessions/' + room._id + '/messages?limit=20',
        );
        assert.ok(first.body.nextBefore);
        await request(
            buyer,
            '/api/chat/sessions/' + room._id + '/messages',
            'POST',
            { text: 'New arrival' },
        );
        const next = await request(
            buyer,
            '/api/chat/sessions/' +
                room._id +
                '/messages?limit=20&before=' +
                first.body.nextBefore,
        );
        assert.equal(next.body.messages.length, 20);
        assert.ok(
            next.body.messages.every(
                (row) =>
                    !first.body.messages.some((old) => old._id === row._id),
            ),
        );
    });
    it('authorizes socket rooms and only acknowledges actual incoming messages in that room', async () => {
        const room = (await start()).body,
            socket = testSocket(buyer),
            stranger = testSocket(outsider);
        try {
            await stranger.dispatch('join_room', room._id);
            assert.equal(stranger.rooms.has(room._id), false);
            await socket.dispatch('join_room', room._id);
            assert.equal(socket.rooms.has(room._id), true);
            const incoming = await Message.create({
                sessionId: room._id,
                senderId: seller.id,
                text: 'Incoming',
            });
            const own = await Message.create({
                sessionId: room._id,
                senderId: buyer.id,
                text: 'Outgoing',
            });
            const foreign = await Message.create({
                sessionId: new mongoose.Types.ObjectId(),
                senderId: seller.id,
                text: 'Other room',
            });
            const data = {
                sessionId: room._id,
                messageIds: [incoming.id, own.id, foreign.id],
            };
            await stranger.dispatch('mark_as_read', data);
            assert.equal((await Message.findById(incoming.id)).isRead, false);
            await socket.dispatch('mark_as_read', data);
            assert.deepEqual(socket.emitted.at(-1).ids, [incoming.id]);
            assert.equal((await Message.findById(own.id)).isRead, false);
            assert.equal((await Message.findById(foreign.id)).isRead, false);
            socket.dispatch('leave_room', room._id);
            assert.equal(socket.rooms.has(room._id), false);
        } finally {
            socket.disconnect();
            stranger.disconnect();
        }
    });
    it('disconnects an already connected socket after token revocation or expiry', async () => {
        const room = (await start()).body,
            socket = testSocket(buyer),
            expired = testSocket(seller);
        try {
            await User.updateOne(
                { _id: buyer.id },
                { $inc: { tokenVersion: 1 } },
            );
            await socket.dispatch('join_room', room._id);
            assert.equal(socket.disconnected, true);
            assert.equal(socket.rooms.has(room._id), false);
            expired.authExpiresAt = Date.now() - 1000;
            await expired.dispatch('join_room', room._id);
            assert.equal(expired.disconnected, true);
        } finally {
            socket.disconnect();
            expired.disconnect();
        }
    });
    it('keeps history usable after a listing is removed and refuses messages to deleted accounts', async () => {
        const room = (await start()).body;
        await Item.deleteOne({ _id: listing.id });
        const detail = await request(buyer, '/api/chat/sessions/' + room._id);
        assert.equal(detail.status, 200);
        assert.equal(detail.body.itemId, null);
        assert.equal(detail.body.listingSnapshot.title, listing.title);
        await User.deleteOne({ _id: seller.id });
        assert.equal(
            (
                await request(
                    buyer,
                    '/api/chat/sessions/' + room._id + '/messages',
                    'POST',
                    { text: 'Hello' },
                )
            ).status,
            410,
        );
    });
});
