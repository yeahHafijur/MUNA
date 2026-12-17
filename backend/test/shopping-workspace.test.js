const { describe, it, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { startDatabase } = require('./helpers/database');
process.env.JWT_SECRET = 'isolated-shopping-tests-only';
const notify = require.resolve('../utils/notificationService');
require.cache[notify] = {
    id: notify,
    filename: notify,
    loaded: true,
    exports: { sendAndSaveNotification: async () => {} },
};
const User = require('../models/User'),
    Shop = require('../models/Shop'),
    Product = require('../models/Product'),
    Order = require('../models/Order'),
    Category = require('../models/ItemCategory');
let server, base, stop, vendor, buyer, shop, product;
const request = async (path, body, authenticated = false) => {
    const res = await fetch(base + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(authenticated
                ? {
                      Authorization:
                          'Bearer ' +
                          jwt.sign(
                              { id: buyer.id, tv: buyer.tokenVersion },
                              process.env.JWT_SECRET,
                          ),
                      'Idempotency-Key': 'shopping-order-001',
                  }
                : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json(), headers: res.headers };
};
const cart = (extra = {}) => ({
    shopId: shop.id,
    items: [{ productId: product.id, quantity: 2, price: 0.01 }],
    ...extra,
});
describe('Cart and search workspace', { concurrency: false }, () => {
    before(async () => {
        stop = await startDatabase();
        await Promise.all(
            [User, Shop, Product, Order, Category].map((model) => model.init()),
        );
        const app = express();
        app.use(express.json());
        app.use('/api/search', require('../routes/searchRoutes'));
        app.use('/api/orders', require('../routes/orderRoutes'));
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        base = 'http://127.0.0.1:' + server.address().port;
    });
    after(async () => {
        if (server) await new Promise((resolve) => server.close(resolve));
        if (stop) await stop();
    });
    beforeEach(async () => {
        assert.equal(mongoose.connection.name, 'muna_test');
        await Promise.all(
            [Order, Product, Shop, User, Category].map((model) =>
                model.deleteMany({}),
            ),
        );
        vendor = await User.create({
            name: 'Vendor',
            phone: '9000000001',
            role: 'vendor',
        });
        buyer = await User.create({ name: 'Buyer', phone: '9000000002' });
        shop = await Shop.create({
            name: 'Local grocery',
            address: 'Main road',
            vendorId: vendor.id,
            location: { type: 'Point', coordinates: [0, 0] },
            deliverySettings: { minimumCharge: 10, maxRange: 5 },
        });
        product = await Product.create({
            name: 'Milk (1L)',
            price: 12.35,
            category: 'Dairy',
            shopId: shop.id,
            image: '/fixture.png',
        });
    });
    it('excludes hidden, pending, suspended and archived products before search pagination', async () => {
        await Product.create({
            name: 'Milk hidden',
            price: 8,
            category: 'Dairy',
            shopId: shop.id,
            isHidden: true,
        });
        await Product.create({
            name: 'Milk pending',
            price: 8,
            category: 'Dairy',
            shopId: shop.id,
            approvalStatus: 'pending',
        });
        for (const data of [{ isActive: false }, { archivedAt: new Date() }]) {
            const other = await Shop.create({
                name: 'Milk secret shop',
                address: 'Private',
                vendorId: vendor.id,
                ...data,
            });
            await Product.create({
                name: 'Milk unavailable shop',
                price: 8,
                category: 'Dairy',
                shopId: other.id,
            });
        }
        const result = await request('/api/search?q=Milk');
        assert.equal(result.status, 200);
        assert.equal(result.body.products.length, 1);
        assert.equal(result.body.shops.length, 0);
        assert.equal(result.body.products[0].shopName, shop.name);
        assert.equal(result.body.products[0].quantity, '');
        assert.equal(result.headers.get('cache-control'), 'no-store');
        const shops = await request('/api/search?q=Local');
        assert.equal(shops.body.shops[0].vendorId, undefined);
        assert.equal(shops.body.shops[0].location, undefined);
    });
    it('matches category names for legacy, ObjectId and string-id rows without exposing foreign categories', async () => {
        const category = await Category.create({
            name: 'Dairy',
            isGlobal: true,
        });
        await Product.create({
            name: 'Curd',
            price: 20,
            category: category._id,
            shopId: shop.id,
        });
        await Product.create({
            name: 'Butter',
            price: 25,
            category: category.id,
            shopId: shop.id,
        });
        const foreign = await Category.create({
            name: 'Private category',
            shopId: new mongoose.Types.ObjectId(),
        });
        await Product.create({
            name: 'Secret label',
            price: 25,
            category: foreign._id,
            shopId: shop.id,
        });
        const result = await request('/api/search?q=Dairy');
        assert.equal(result.body.products.length, 3);
        assert.ok(
            result.body.products.every((row) => row.category === 'Dairy'),
        );
        assert.equal(
            (await request('/api/search?q=Private')).body.products.length,
            0,
        );
    });
    it('treats regex characters literally, bounds input and does not turn malformed input into server errors', async () => {
        await Product.create({
            name: 'Milk 1L',
            price: 10,
            category: 'Dairy',
            shopId: shop.id,
        });
        assert.equal(
            (await request('/api/search?q=' + encodeURIComponent('Milk (1L)')))
                .body.products.length,
            1,
        );
        assert.equal(
            (await request('/api/search?q=.*')).body.products.length,
            0,
        );
        assert.equal((await request('/api/search?q=a&q=b')).status, 400);
        assert.equal(
            (await request('/api/search?q=' + 'x'.repeat(101))).status,
            400,
        );
        assert.deepEqual(
            (await request('/api/search?q=%20')).body.products,
            [],
        );
    });
    it('returns stable, complete product counts and offers an availability filter', async () => {
        await Product.insertMany(
            Array.from({ length: 25 }, (_, i) => ({
                name: 'Milk ' + String(i).padStart(2, '0'),
                price: 10,
                category: 'Dairy',
                shopId: shop.id,
                inStock: i !== 0,
            })),
        );
        const first = await request('/api/search?q=Milk'),
            second = await request('/api/search?q=Milk&page=2');
        assert.equal(first.body.pagination.products.total, 26);
        assert.equal(first.body.products.length, 20);
        assert.equal(second.body.products.length, 6);
        assert.ok(
            second.body.products.every(
                (row) =>
                    !first.body.products.some((old) => old._id === row._id),
            ),
        );
        assert.equal(
            (await request('/api/search?q=Milk&available=true')).body.pagination
                .products.total,
            25,
        );
        await Shop.updateOne({ _id: shop.id }, { isOpen: false });
        assert.equal(
            (await request('/api/search?q=Milk&available=true')).body.products
                .length,
            0,
        );
        assert.equal(
            (await request('/api/search?q=Milk')).body.products[0].shopIsOpen,
            false,
        );
    });
    it('returns an actionable error when search storage is unavailable', async () => {
        const stub = mock.method(Product, 'aggregate', () => {
            throw new Error('Private connection detail');
        });
        try {
            const result = await request('/api/search?q=Milk');
            assert.equal(result.status, 503);
            assert.doesNotMatch(result.body.message, /Private/);
        } finally {
            stub.mock.restore();
        }
    });
    it('refreshes server prices without requiring login or inventing a delivery fee', async () => {
        const result = await request('/api/orders/preview', cart());
        assert.equal(result.status, 200);
        assert.equal(result.body.subtotal, 24.7);
        assert.equal(result.body.items[0].price, 12.35);
        assert.equal(result.body.total, null);
        assert.equal(result.body.deliveryFee, null);
        assert.equal(result.body.canCheckout, false);
        assert.equal(result.body.shop.vendorId, undefined);
        assert.match(result.headers.get('cache-control'), /no-store/);
        assert.equal(await Order.countDocuments(), 0);
        const quoted = await request(
            '/api/orders/preview',
            cart({ deliveryLocation: { lat: 0, lng: 0 } }),
        );
        assert.equal(quoted.body.total, 34.7);
        assert.equal(quoted.body.canCheckout, true);
    });
    it('keeps inventory visible for range errors and explains minimum orders or closed stores', async () => {
        const far = await request(
            '/api/orders/preview',
            cart({ deliveryLocation: { lat: 1, lng: 1 } }),
        );
        assert.equal(far.status, 200);
        assert.equal(far.body.items.length, 1);
        assert.equal(far.body.total, null);
        assert.match(far.body.deliveryError, /within/);
        await Shop.updateOne(
            { _id: shop.id },
            { 'deliverySettings.minOrderAmount': 50, isOpen: false },
        );
        const result = await request(
            '/api/orders/preview',
            cart({ deliveryLocation: { lat: 0, lng: 0 } }),
        );
        assert.equal(result.body.minimumRemaining, 25.3);
        assert.equal(result.body.shop.isOpen, false);
        assert.equal(result.body.canCheckout, false);
    });
    it('does not expose hidden or foreign item data through cart preview', async () => {
        await Product.updateOne({ _id: product.id }, { isHidden: true });
        const result = await request('/api/orders/preview', cart());
        assert.equal(result.body.items[0].available, false);
        assert.equal(result.body.items[0].price, null);
        assert.equal(result.body.items[0].name, 'Item unavailable');
        await Product.updateOne(
            { _id: product.id },
            { isHidden: false, inStock: false },
        );
        assert.equal(
            (await request('/api/orders/preview', cart())).body.items[0]
                .available,
            false,
        );
        await Product.updateOne(
            { _id: product.id },
            { shopId: new mongoose.Types.ObjectId() },
        );
        assert.equal(
            (await request('/api/orders/preview', cart())).body.items[0].price,
            null,
        );
    });
    it('normalizes duplicates and validates quantities, IDs and delivery coordinates', async () => {
        const merged = await request(
            '/api/orders/preview',
            cart({
                items: [
                    { productId: product.id, quantity: 2 },
                    { productId: product.id, quantity: 3 },
                ],
            }),
        );
        assert.equal(merged.body.items.length, 1);
        assert.equal(merged.body.items[0].quantity, 5);
        for (const extra of [
            { items: [] },
            { items: [{ productId: product.id, quantity: true }] },
            { items: [{ productId: product.id, quantity: 51 }] },
            { shopId: {} },
            { deliveryLocation: { lat: '', lng: 0 } },
        ])
            assert.equal(
                (await request('/api/orders/preview', cart(extra))).status,
                400,
            );
    });
    it('rejects a changed confirmed total before creating an order and safely replays a committed retry', async () => {
        const body = cart({
            deliveryLocation: { address: 'Home', lat: 0, lng: 0 },
            expectedTotal: 34.7,
            customerPhone: buyer.phone,
        });
        await Product.updateOne({ _id: product.id }, { price: 20 });
        assert.equal((await request('/api/orders', body, true)).status, 409);
        assert.equal(await Order.countDocuments(), 0);
        body.expectedTotal = 50;
        const created = await request('/api/orders', body, true);
        assert.equal(created.status, 201);
        await Product.updateOne({ _id: product.id }, { price: 99 });
        const replay = await request('/api/orders', body, true);
        assert.equal(replay.status, 200);
        assert.equal(replay.body._id, created.body._id);
        assert.equal(replay.body.totalAmount, 50);
        assert.equal(await Order.countDocuments(), 1);
        for (const expectedTotal of [true, null, '', -1])
            assert.equal(
                (await request('/api/orders', { ...body, expectedTotal }, true))
                    .status,
                400,
            );
    });
});
