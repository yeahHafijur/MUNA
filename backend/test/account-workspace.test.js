const { describe, it, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { startDatabase } = require('./helpers/database');
process.env.JWT_SECRET = 'muna-isolated-account-tests';
const notificationPath = require.resolve('../utils/notificationService');
const notifications = {
    sendAndSaveNotification: async () => {},
    removeFcmToken: async () => {},
};
require.cache[notificationPath] = {
    id: notificationPath,
    filename: notificationPath,
    loaded: true,
    exports: notifications,
};
const User = require('../models/User');
const Shop = require('../models/Shop');
const Product = require('../models/Product');
const Order = require('../models/Order');
const models = [User, Shop, Product, Order];
let server,
    baseUrl,
    closeDatabase,
    customer,
    other,
    vendor,
    admin,
    shop,
    product;
const tokenFor = (user) =>
    jwt.sign(
        { id: user.id, role: user.role, tv: user.tokenVersion },
        process.env.JWT_SECRET,
    );
const request = async (user, path, method = 'GET', body, token) => {
    const response = await fetch(baseUrl + path, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(user || token
                ? { Authorization: 'Bearer ' + (token || tokenFor(user)) }
                : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
        status: response.status,
        body: await response.json(),
        headers: response.headers,
    };
};
const location = (extra) => ({
    name: 'Home',
    address: 'House 1, Test Road',
    lat: 0,
    lng: 0,
    ...extra,
});
const checkout = () => ({
    shopId: shop.id,
    items: [{ productId: product.id, quantity: 1 }],
    deliveryLocation: { lat: 0, lng: 0, address: 'Test' },
});
const seedOrder = (extra) =>
    Order.create({
        shopId: shop.id,
        customerId: customer.id,
        items: [],
        totalAmount: 30,
        deliveryOtp: '1234',
        deliveryLocation: { address: 'Test', lat: 0, lng: 0 },
        ...extra,
    });

describe('Connected account workspace', { concurrency: false }, () => {
    before(async () => {
        closeDatabase = await startDatabase();
        await Promise.all(models.map((model) => model.init()));
        const app = express();
        app.use(express.json());
        app.set('socketio', { in: () => ({ disconnectSockets: () => {} }) });
        app.use('/api/auth', require('../routes/authRoutes'));
        app.use('/api/user', require('../routes/userRoutes'));
        app.use('/api/orders', require('../routes/orderRoutes'));
        app.use((error, req, res, next) =>
            res.status(500).json({ message: error.message }),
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
        assert.equal(mongoose.connection.host, '127.0.0.1');
        await Promise.all(models.map((model) => model.deleteMany({})));
        customer = await User.create({
            name: 'Customer',
            email: 'customer@example.invalid',
            phone: '9000000001',
        });
        other = await User.create({
            name: 'Other',
            email: 'other@example.invalid',
            phone: '9000000002',
        });
        vendor = await User.create({
            name: 'Vendor',
            email: 'vendor@example.invalid',
            phone: '9000000003',
            role: 'vendor',
        });
        admin = await User.create({
            name: 'Admin',
            email: 'admin@example.invalid',
            phone: '9000000004',
            role: 'super_admin',
        });
        shop = await Shop.create({
            name: 'Test shop',
            address: 'Test',
            vendorId: vendor.id,
            location: { type: 'Point', coordinates: [0, 0] },
        });
        product = await Product.create({
            shopId: shop.id,
            name: 'Milk',
            price: 30,
            category: 'Dairy',
        });
    });
    it('guards account data and returns no-store snapshots without session internals', async () => {
        assert.equal((await request(null, '/api/user/locations')).status, 401);
        const result = await request(customer, '/api/auth/me');
        assert.equal(result.status, 200);
        assert.equal(result.body.locationsVersion, 0);
        assert.equal(result.body.tokenVersion, undefined);
        assert.equal(result.body.fcmTokens, undefined);
        assert.equal(result.headers.get('cache-control'), 'no-store');
    });
    it('supports stable address retry IDs and preserves legacy list callers', async () => {
        const body = location({
            locationId: new mongoose.Types.ObjectId().toString(),
        });
        const results = await Promise.all([
            request(customer, '/api/user/locations', 'POST', body),
            request(customer, '/api/auth/save-location', 'POST', body),
        ]);
        assert.ok(results.every((result) => result.status === 200));
        assert.equal(
            (await User.findById(customer.id)).savedLocations.length,
            1,
        );
        assert.equal(
            (await request(customer, '/api/user/locations')).body.length,
            1,
        );
        const snapshot = await request(
            customer,
            '/api/user/locations?snapshot=true',
        );
        assert.equal(snapshot.body.locationsVersion, 1);
        assert.equal(snapshot.body.savedLocations[0].lat, 0);
        assert.equal(
            (
                await request(customer, '/api/user/locations', 'POST', {
                    ...body,
                    address: 'Changed',
                })
            ).status,
            409,
        );
    });
    it('enforces the twenty-address limit atomically under concurrent saves', async () => {
        await User.updateOne(
            { _id: customer.id },
            {
                savedLocations: Array.from({ length: 19 }, (_, index) =>
                    location({ name: 'Saved ' + index }),
                ),
            },
        );
        const results = await Promise.all(
            [1, 2, 3].map((index) =>
                request(
                    customer,
                    '/api/user/locations',
                    'POST',
                    location({ name: 'New ' + index }),
                ),
            ),
        );
        assert.equal(
            results.filter((result) => result.status === 200).length,
            1,
        );
        assert.equal(
            (await User.findById(customer.id)).savedLocations.length,
            20,
        );
    });
    it('does not lose other addresses when additions race deletion', async () => {
        const initial = await request(
            customer,
            '/api/user/locations',
            'POST',
            location(),
        );
        const id = initial.body.savedLocations[0]._id;
        const results = await Promise.all([
            request(customer, '/api/user/locations/' + id, 'DELETE'),
            request(
                customer,
                '/api/user/locations',
                'POST',
                location({ name: 'Work' }),
            ),
            request(
                customer,
                '/api/user/locations',
                'POST',
                location({ name: 'Office' }),
            ),
        ]);
        assert.ok(results.every((result) => result.status === 200));
        const user = await User.findById(customer.id);
        assert.equal(user.savedLocations.length, 2);
        assert.equal(user.locationsVersion, 4);
    });
    it('scopes address edits and detects stale multi-screen versions', async () => {
        const saved = await request(
            customer,
            '/api/user/locations',
            'POST',
            location(),
        );
        const id = saved.body.savedLocations[0]._id;
        assert.equal(
            (
                await request(
                    other,
                    '/api/user/locations/' + id,
                    'PUT',
                    location({ version: 1 }),
                )
            ).status,
            404,
        );
        assert.equal(
            (await request(other, '/api/user/locations/' + id, 'DELETE'))
                .status,
            404,
        );
        assert.equal(
            (
                await request(
                    customer,
                    '/api/user/locations/' + id,
                    'PUT',
                    location({ name: 'Updated', version: 1 }),
                )
            ).status,
            200,
        );
        assert.equal(
            (
                await request(
                    customer,
                    '/api/user/locations/' + id,
                    'PUT',
                    location({ name: 'Stale', version: 1 }),
                )
            ).status,
            409,
        );
        assert.equal(
            (await User.findById(customer.id)).savedLocations[0].name,
            'Updated',
        );
    });
    it('rejects invalid coordinates, labels and oversized address payloads', async () => {
        for (const body of [
            location({ lat: 91 }),
            location({ lng: true }),
            location({ lat: '' }),
            location({ name: ' ' }),
            location({ address: 'x'.repeat(1001) }),
            location({ locationId: 'bad-id' }),
        ]) {
            assert.equal(
                (await request(customer, '/api/user/locations', 'POST', body))
                    .status,
                400,
            );
        }
    });
    it('updates only personal details and protects Google identity and role', async () => {
        const result = await request(customer, '/api/user/profile', 'PUT', {
            name: ' New name ',
            phone: '9000000010',
            role: 'super_admin',
            googleId: 'fake',
            tokenVersion: 999,
        });
        assert.equal(result.status, 200);
        assert.equal(result.body.user.name, 'New name');
        assert.equal(result.body.user.role, 'customer');
        assert.equal((await User.findById(customer.id)).googleId, undefined);
        assert.equal(
            (
                await request(customer, '/api/user/profile', 'PUT', {
                    name: 'Name',
                    email: 'different@example.invalid',
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await request(customer, '/api/user/profile', 'PUT', {
                    name: 'Name',
                    phone: other.phone,
                })
            ).status,
            400,
        );
    });
    it('blocks deletion during active orders and requires support for business accounts', async () => {
        await seedOrder({ status: 'accepted' });
        assert.equal(
            (await request(customer, '/api/user/account', 'DELETE')).status,
            409,
        );
        assert.ok(await User.exists({ _id: customer.id }));
        assert.equal(
            (await request(vendor, '/api/user/account', 'DELETE')).status,
            403,
        );
        assert.equal(
            (await request(admin, '/api/user/account', 'DELETE')).status,
            403,
        );
    });
    it('deletes the customer profile, expires the cookie and retains completed orders', async () => {
        const order = await seedOrder({ status: 'delivered' });
        const oldToken = tokenFor(customer);
        const deleted = await request(customer, '/api/user/account', 'DELETE');
        assert.equal(deleted.status, 200);
        assert.match(deleted.headers.get('set-cookie'), /token=;/);
        assert.equal(await User.findById(customer.id), null);
        assert.ok(await Order.exists({ _id: order.id }));
        assert.equal(
            (await request(null, '/api/auth/me', 'GET', undefined, oldToken))
                .status,
            401,
        );
    });
    it('rolls back failed deletion without revoking a surviving account', async () => {
        const spy = mock.method(User.prototype, 'deleteOne', async () => {
            throw new Error('Injected deletion failure');
        });
        try {
            assert.equal(
                (await request(customer, '/api/user/account', 'DELETE')).status,
                500,
            );
        } finally {
            spy.mock.restore();
        }
        assert.equal((await User.findById(customer.id)).__v, customer.__v);
        assert.equal((await request(customer, '/api/auth/me')).status, 200);
    });
    it('never creates a new order for a concurrently deleted customer', async () => {
        for (let index = 0; index < 3; index++) {
            const buyer = await User.create({
                name: 'Race buyer',
                email: `race${index}@example.invalid`,
                phone: `911111111${index}`,
            });
            const [placed, deleted] = await Promise.all([
                request(buyer, '/api/orders', 'POST', checkout()),
                request(buyer, '/api/user/account', 'DELETE'),
            ]);
            const orders = await Order.countDocuments({ customerId: buyer.id });
            const exists = !!(await User.exists({ _id: buyer.id }));
            assert.ok(orders === 0 || exists);
            assert.ok([200, 409].includes(deleted.status));
            assert.ok([201, 401].includes(placed.status));
        }
    });
    it('revokes logout tokens even if FCM cleanup fails', async () => {
        const token = tokenFor(customer);
        const spy = mock.method(notifications, 'removeFcmToken', async () => {
            throw new Error('Injected FCM failure');
        });
        try {
            assert.equal(
                (
                    await request(customer, '/api/auth/logout', 'POST', {
                        fcmToken: 'fixture-token',
                    })
                ).status,
                200,
            );
        } finally {
            spy.mock.restore();
        }
        assert.equal(
            (await request(null, '/api/auth/me', 'GET', undefined, token))
                .status,
            401,
        );
    });
    it('does not claim confirmed logout when database revocation fails', async () => {
        const spy = mock.method(User, 'findByIdAndUpdate', async () => {
            throw new Error('Injected DB failure');
        });
        try {
            const result = await request(
                customer,
                '/api/auth/logout',
                'POST',
                {},
            );
            assert.equal(result.status, 503);
            assert.match(result.headers.get('set-cookie'), /token=;/);
        } finally {
            spy.mock.restore();
        }
    });
});
