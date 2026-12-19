const { describe, it, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const { startDatabase } = require('./helpers/database');

process.env.JWT_SECRET = 'muna-isolated-regression-tests';
process.env.GOOGLE_CLIENT_ID = 'test-google-client, test-native-client, ';
// Keep real database behavior, but never load Firebase credentials or send pushes.
const notifications = [];
const notificationPath = require.resolve('../utils/notificationService');
require.cache[notificationPath] = { id: notificationPath, filename: notificationPath, loaded: true,
    exports: { sendAndSaveNotification: async (...args) => { notifications.push(args); }, removeFcmToken: async () => {} } };

const User = require('../models/User');
const Shop = require('../models/Shop');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { dayRange } = require('../utils/dateRange');
const { calculateDeliveryQuote, coordinates } = require('../utils/delivery');
let closeDatabase;
let server;
let baseUrl;
let vendor;
let customer;
let admin;
let shop;
let product;

const request = async (user, url, method = 'GET', body, headers = {}) => {
    const token = user ? jwt.sign({ id: user.id, role: user.role, tv: user.tokenVersion }, process.env.JWT_SECRET) : null;
    const response = await fetch(baseUrl + url, { method, headers: {
        'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json(), headers: response.headers };
};
const cart = overrides => ({ shopId: shop.id, items: [{ productId: product.id, quantity: 2, price: 0.01 }],
    totalAmount: 0.01, deliveryLocation: { address: 'Test address', lat: 24, lng: 91 }, ...overrides });
const seedOrder = async (status = 'pending') => Order.create({ customerId: customer.id, shopId: shop.id,
    items: [{ productId: product.id, name: product.name, quantity: 2, price: product.price }],
    totalAmount: 34.68, deliveryFee: 10, deliveryLocation: { address: 'Test', lat: 24, lng: 91 },
    deliveryOtp: '1234', status });

describe('Commerce and identity regressions', { concurrency: false }, () => {
    before(async () => {
        closeDatabase = await startDatabase();
        await Promise.all([User.init(), Shop.init(), Product.init(), Order.init()]);
        const app = express();
        app.use(express.json());
        app.use('/api/orders', require('../routes/orderRoutes'));
        app.use('/api/shops', require('../routes/shopRoutes'));
        app.use('/api/auth', require('../routes/authRoutes'));
        app.use('/api/user', require('../routes/userRoutes'));
        app.use((error, req, res, next) => res.status(500).json({ message: error.message }));
        server = app.listen(0, '127.0.0.1');
        await new Promise(resolve => server.once('listening', resolve));
        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });
    after(async () => {
        if (server) await new Promise(resolve => server.close(resolve));
        if (closeDatabase) await closeDatabase();
    });
    beforeEach(async () => {
        assert.equal(mongoose.connection.name, 'muna_test');
        assert.equal(mongoose.connection.host, '127.0.0.1');
        await Promise.all([Order.deleteMany({}), Product.deleteMany({}), Shop.deleteMany({}), User.deleteMany({})]);
        notifications.length = 0;
        vendor = await User.create({ name: 'Vendor', email: 'vendor@example.invalid', role: 'vendor', phone: '9000000001' });
        customer = await User.create({ name: 'Customer', email: 'customer@example.invalid', role: 'customer', phone: '9000000002' });
        admin = await User.create({ name: 'Admin', email: 'admin@example.invalid', role: 'super_admin', phone: '9000000003' });
        shop = await Shop.create({ name: 'Test shop', address: 'Test', vendorId: vendor.id,
            location: { type: 'Point', coordinates: [91, 24] }, deliverySettings: { minimumCharge: 10, maxRange: 5 } });
        product = await Product.create({ name: 'Test item', price: 12.34, category: 'General', shopId: shop.id });
    });

    it('recomputes totals from stored prices and applies the shared delivery quote', async () => {
        const response = await request(customer, '/api/orders', 'POST', cart());
        assert.equal(response.status, 201);
        assert.equal(response.body.totalAmount, 34.68);
        assert.equal(response.body.items[0].price, 12.34);
        assert.equal(response.body.deliveryOtp.length, 4);
        assert.equal(notifications.length, 1);
    });
    it('keeps the recipient separate from the buyer and binds retries to that recipient', async () => {
        const recipient = { name: 'Mother', phone: '9876543210' };
        const headers = { 'Idempotency-Key': 'family-checkout-001' };
        const post = value => request(customer, '/api/orders', 'POST', cart({ recipient: value }), headers);
        assert.equal((await post({ ...recipient, phone: 'bad' })).status, 400);
        assert.equal((await post({ ...recipient, name: '  ' })).status, 400);
        const result = await post(recipient);
        assert.equal(result.status, 201);
        assert.deepEqual(result.body.recipient, recipient);
        assert.equal((await post(recipient)).status, 200);
        assert.equal((await post({ ...recipient, name: 'Father' })).status, 409);
        assert.equal((await User.findById(customer.id)).phone, customer.phone);
        const rows = await request(vendor, '/api/orders/vendor?search=9876543210');
        assert.deepEqual(rows.body.orders[0].recipient, recipient);
        assert.equal(rows.body.orders[0].deliveryOtp, undefined);
    });
    it('replays parallel checkout requests without creating duplicate orders', async () => {
        const results = await Promise.all(Array.from({ length: 3 }, () => request(customer, '/api/orders', 'POST', cart(), { 'Idempotency-Key': 'checkout-attempt-001' })));
        assert.deepEqual(results.map(result => result.status).sort(), [200, 200, 201]);
        assert.equal(new Set(results.map(result => result.body._id)).size, 1);
        assert.equal(await Order.countDocuments(), 1);
        assert.equal(notifications.length, 1);
        const changed = await request(customer, '/api/orders', 'POST', cart({ instructions: 'Different order' }), { 'Idempotency-Key': 'checkout-attempt-001' });
        assert.equal(changed.status, 409);
    });
    it('rolls back checkout if a first-time phone update conflicts', async () => {
        await User.updateOne({ _id: customer.id }, { $unset: { phone: 1 } });
        const result = await request(customer, '/api/orders', 'POST', cart({ customerPhone: vendor.phone }));
        assert.equal(result.status, 409);
        assert.equal(await Order.countDocuments(), 0);
        assert.equal(notifications.length, 0);
    });
    it('rejects suspended shops and hidden, pending or unavailable products', async () => {
        await Shop.updateOne({ _id: shop.id }, { isActive: false });
        assert.equal((await request(customer, '/api/orders', 'POST', cart())).status, 400);
        await Shop.updateOne({ _id: shop.id }, { isActive: true });
        for (const invalid of [{ isHidden: true }, { approvalStatus: 'pending' }, { inStock: false }]) {
            await Product.updateOne({ _id: product.id }, { isHidden: false, approvalStatus: 'approved', inStock: true, ...invalid });
            assert.equal((await request(customer, '/api/orders', 'POST', cart())).status, 400);
        }
        assert.equal(await Order.countDocuments(), 0);
    });
    it('rejects missing geometry, invalid coordinates and combined quantity overflow', async () => {
        for (const location of [{ lat: null, lng: 91 }, { lat: 91, lng: 91 }, { lat: '', lng: 91 }]) {
            assert.equal((await request(customer, '/api/orders', 'POST', cart({ deliveryLocation: { address: 'Test', ...location } }))).status, 400);
        }
        assert.equal((await request(customer, '/api/orders', 'POST', cart({ items: [{ productId: product.id, quantity: 30 }, { productId: product.id, quantity: 30 }] }))).status, 400);
        await Shop.updateOne({ _id: shop.id }, { $unset: { location: 1 } });
        assert.equal((await request(customer, '/api/orders', 'POST', cart())).status, 400);
        assert.equal((await request(customer, `/api/shops/${shop.id}/calculate-delivery`, 'POST', { lat: 24, lng: 91 })).status, 400);
    });
    it('delivers exactly once when two valid PIN requests race', async () => {
        const order = await seedOrder('out_for_delivery');
        const results = await Promise.all([1, 2].map(() => request(vendor, `/api/orders/${order.id}/status`, 'PUT', { status: 'delivered', deliveryOtp: '1234' })));
        assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
        assert.equal((await Product.findById(product.id)).salesCount, 2);
        assert.equal(notifications.length, 1);
        const success = results.find(result => result.status === 200).body;
        assert.equal(success.deliveryOtp, undefined);
        assert.equal(success.otpAttempts, undefined);
    });
    it('rolls back delivery if its sales update fails', async () => {
        const order = await seedOrder('out_for_delivery');
        const failure = mock.method(Product, 'bulkWrite', async () => { throw new Error('Temporary write failure'); });
        try {
            const result = await request(vendor, `/api/orders/${order.id}/status`, 'PUT', { status: 'delivered', deliveryOtp: '1234' });
            assert.equal(result.status, 500);
            assert.equal((await Order.findById(order.id)).status, 'out_for_delivery');
            assert.equal((await Product.findById(product.id)).salesCount, 0);
        } finally { failure.mock.restore(); }
    });
    it('counts parallel PIN failures and enforces the lockout', async () => {
        const order = await seedOrder('out_for_delivery');
        const results = await Promise.all(Array.from({ length: 6 }, () => request(vendor, `/api/orders/${order.id}/status`, 'PUT', { status: 'delivered', deliveryOtp: '0000' })));
        assert.equal(results.filter(result => result.status === 400).length, 5);
        assert.equal(results.filter(result => result.status === 429).length, 1);
        const stored = await Order.findById(order.id);
        assert.equal(stored.otpAttempts, 5);
        assert.ok(stored.otpLockedUntil > new Date());
        assert.equal((await request(vendor, `/api/orders/${order.id}/status`, 'PUT', { status: 'delivered', deliveryOtp: '1234' })).status, 429);
        await Order.updateOne({ _id: order.id }, { otpLockedUntil: new Date(Date.now() - 1000) });
        assert.equal((await request(vendor, `/api/orders/${order.id}/status`, 'PUT', { status: 'delivered', deliveryOtp: '1234' })).status, 200);
    });
    it('allows only one winner when customer cancellation races vendor acceptance', async () => {
        const order = await seedOrder();
        const results = await Promise.all([
            request(customer, `/api/orders/${order.id}/cancel`, 'PUT', {}),
            request(vendor, `/api/orders/${order.id}/status`, 'PUT', { status: 'accepted' })
        ]);
        assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    });
    it('does not report a committed cancellation as failed when notification lookup fails', async () => {
        const order = await seedOrder();
        const failure = mock.method(Shop, 'findById', () => { throw new Error('Temporary lookup failure'); });
        try {
            assert.equal((await request(customer, `/api/orders/${order.id}/cancel`, 'PUT', {})).status, 200);
            assert.equal((await Order.findById(order.id)).status, 'cancelled');
        } finally { failure.mock.restore(); }
    });
    it('finds an older active order after more than 100 completed orders', async () => {
        const active = await seedOrder();
        await Order.updateOne({ _id: active.id }, { createdAt: new Date('2026-01-01T00:00:00Z') });
        const template = (await seedOrder('delivered')).toObject();
        delete template._id;
        await Order.insertMany(Array.from({ length: 101 }, () => ({ ...template, createdAt: new Date() })));
        const result = await request(vendor, '/api/orders/vendor?status=active&limit=100');
        assert.equal(result.body.orders.length, 1);
        assert.equal(result.body.orders[0]._id, active.id);
        assert.equal(result.body.orders[0].deliveryOtp, undefined);
        const history = await request(customer, '/api/orders/customer?page=2&limit=20');
        assert.equal(history.body.orders.length, 20);
        assert.ok(history.body.pagination.pages > 2);
    });
    it('prevents vendor reactivation but permits admin suspension changes', async () => {
        await Shop.updateOne({ _id: shop.id }, { isActive: false });
        assert.equal((await request(vendor, `/api/shops/${shop.id}`, 'PUT', { isActive: true })).status, 403);
        assert.equal((await request(admin, `/api/shops/${shop.id}`, 'PUT', { isActive: true })).status, 200);
    });
    it('returns complete scoped stats without downloading paginated order lists', async () => {
        await seedOrder('pending');
        await seedOrder('delivered');
        await seedOrder('delivered');
        const result = await request(vendor, '/api/orders/vendor/stats');
        assert.equal(result.status, 200);
        assert.equal(result.body.liveOrders, 1);
        assert.equal(result.body.totalProducts, 1);
        assert.ok(Math.abs(result.body.todayRevenue - 69.36) < 0.001);
        assert.equal((await request(customer, '/api/orders/vendor/stats')).status, 403);
    });
    it('blocks removal with active orders and archives without losing history', async () => {
        const order = await seedOrder();
        assert.equal((await request(admin, `/api/shops/${shop.id}`, 'DELETE')).status, 409);
        await Order.updateOne({ _id: order.id }, { status: 'delivered' });
        assert.equal((await request(admin, `/api/shops/${shop.id}`, 'DELETE')).status, 200);
        const archived = await Shop.findById(shop.id);
        assert.ok(archived.archivedAt);
        assert.equal(archived.isActive, false);
        assert.ok(await Product.exists({ _id: product.id }));
        const history = await request(customer, '/api/orders/customer');
        assert.equal(history.body.orders[0].shopId.name, shop.name);
        assert.equal((await request(null, `/api/shops/${shop.id}`)).status, 404);
    });
    it('cannot archive a shop underneath a concurrent checkout', async () => {
        const [placed, archived] = await Promise.all([
            request(customer, '/api/orders', 'POST', cart()), request(admin, `/api/shops/${shop.id}`, 'DELETE')
        ]);
        assert.ok((placed.status === 201 && archived.status === 409) || (placed.status === 400 && archived.status === 200));
        const stored = await Shop.findById(shop.id);
        assert.equal(!!stored.archivedAt && (await Order.countDocuments({ status: 'pending' })) > 0, false);
    });
    it('rejects negative money in the actual Mongoose schemas', async () => {
        product.price = -1;
        await assert.rejects(product.validate(), { name: 'ValidationError' });
        shop.deliverySettings.minimumCharge = -10;
        await assert.rejects(shop.validate(), { name: 'ValidationError' });
    });
    it('refuses a mismatched Google identity and disallows unverified email edits', async () => {
        await User.updateOne({ _id: customer.id }, { googleId: 'existing-google-sub' });
        const verification = mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({ getPayload: () => ({
            sub: 'different-google-sub', email: customer.email, email_verified: true, name: 'Google User'
        }) }));
        try { assert.equal((await request(null, '/api/auth/google-login', 'POST', { credential: 'test-credential' })).status, 409); }
        finally { verification.mock.restore(); }
        assert.deepEqual(verification.mock.calls[0].arguments[0].audience, ['test-google-client', 'test-native-client']);
        assert.equal((await request(customer, '/api/user/profile', 'PUT', { name: 'Customer', email: 'someone@example.invalid' })).status, 400);
    });
    it('uses Kolkata day boundaries and accepts valid zero coordinates', () => {
        const range = dayRange('2026-11-03');
        assert.equal(range.$gte.toISOString(), '2026-11-02T18:30:00.000Z');
        assert.equal(range.$lt.toISOString(), '2026-11-03T18:30:00.000Z');
        assert.throws(() => dayRange('2026-02-30'));
        assert.deepEqual(coordinates(0, 0), { lat: 0, lng: 0 });
        assert.equal(calculateDeliveryQuote({ location: { coordinates: [0, 0] } }, 0, 0).deliveryFee, 0);
    });
    it('supports cookie socket auth and rejects revoked tokens', async () => {
        const { socketAuth } = require('../middleware/socketAuth');
        const token = jwt.sign({ id: customer.id, tv: 0 }, process.env.JWT_SECRET);
        const socket = { handshake: { auth: {} }, request: { cookies: { token } } };
        const authenticate = () => new Promise(resolve => socketAuth(socket, error => resolve(error)));
        assert.equal(await authenticate(), undefined);
        assert.equal(String(socket.user._id), customer.id);
        await User.updateOne({ _id: customer.id }, { $inc: { tokenVersion: 1 } });
        assert.equal((await authenticate()).message, 'Invalid token');
    });
    it('returns a no-store session snapshot without exposing auth internals', async () => {
        const result = await request(customer, '/api/auth/me');
        assert.equal(result.status, 200);
        assert.equal(result.body._id, customer.id);
        assert.equal(result.body.tokenVersion, undefined);
        assert.equal(result.body.googleId, undefined);
        assert.match(result.headers.get('cache-control'), /no-store/);
    });
    it('reads and removes a wishlist item with a legacy string category', async () => {
        await User.updateOne({ _id: customer.id }, { $addToSet: { wishlist: product.id } });
        const result = await request(customer, '/api/user/wishlist');
        assert.equal(result.status, 200);
        assert.equal(result.body[0]._id, product.id);
        assert.equal((await request(customer, `/api/user/wishlist/${product.id}`, 'DELETE')).status, 200);
        assert.deepEqual((await request(customer, '/api/user/wishlist')).body, []);
    });
});
