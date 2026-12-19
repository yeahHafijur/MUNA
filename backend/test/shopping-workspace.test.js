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
        app.use('/api/products', require('../routes/productRoutes'));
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
    it('keeps shopping suggestions private, current and within range', async () => {
        const route = '/api/orders/suggestions';
        const pin = { lat: 0, lng: 0, recent: [product.id, product.id] };
        const order = {
            shopId: shop.id, customerId: buyer.id, deliveryOtp: '123456',
            items: [{ productId: product.id, quantity: 1, price: 4, name: 'Old' }],
            totalAmount: 4, deliveryLocation: { lat: 0, lng: 0, address: 'Home' },
        };
        await Order.create({ ...order, status: 'cancelled' });
        await Order.create({ ...order, customerId: vendor.id, status: 'delivered' });
        assert.equal((await request(route, pin)).status, 401);
        assert.deepEqual((await request(route, pin, true)).body.frequent, []);
        await Order.create({ ...order, status: 'delivered' });
        const result = await request(route, pin, true);
        assert.equal(result.body.frequent[0].price, 12.35);
        assert.equal(result.body.recent.length, 1);
        assert.match(result.headers.get('cache-control'), /no-store/);
        assert.deepEqual((await request('/api/products/recent', pin)).body.frequent, []);
        const empty = { frequent: [], recent: [] };
        assert.deepEqual((await request(route, { ...pin, lng: 1 }, true)).body, empty);
        await Product.updateOne({ _id: product.id }, { inStock: false });
        assert.deepEqual((await request(route, pin, true)).body, empty);
        assert.equal((await request(route, { recent: ['bad'] }, true)).status, 400);
    });
    it('pages the entire shop across the stock boundary and keeps full category counts', async () => {
        const url = '/api/products/' + shop.id + '?paginated=true';
        const category = await Category.create({ name: 'Dairy', shopId: shop.id });
        await Product.insertMany(Array.from({ length: 51 }, (_, i) => ({
            name: 'Item ' + i, shopId: shop.id, price: 15, inStock: i < 24,
            category: i === 50 ? 'Fruit' : i % 2 ? category.id : category._id,
            description: 'Details are not needed by a product card',
        })));
        await Product.create({ name: 'Hidden', category: 'Fruit', shopId: shop.id, price: 4, isHidden: true });
        const first = await request(url);
        assert.equal(first.status, 200);
        assert.deepEqual(first.body.counts, { Dairy: 51, Fruit: 1 });
        assert.equal(first.body.items.length, 24);
        assert.ok(first.body.items.every(row => row.inStock && !('description' in row)));
        const second = await request(url + '&cursor=' + first.body.nextCursor);
        const last = await request(url + '&cursor=' + second.body.nextCursor);
        assert.equal(second.body.items.length, 24);
        assert.equal(last.body.items.length, 4);
        assert.equal(last.body.nextCursor, null);
        const rows = [first, second, last].flatMap(page => page.body.items);
        assert.equal(new Set(rows.map(row => row._id)).size, 52);
        assert.ok(rows.slice(25).every(row => !row.inStock));
        assert.equal((await request(url + '&category=Fruit&q=50')).body.items[0].name, 'Item 50');
        assert.equal((await request(url + '&q=Dairy')).body.items.length, 24);
        assert.equal((await request(url + '&q=.*')).body.items.length, 0);
        const related = await request(url + '&limit=6&exclude=' + product.id);
        assert.equal(related.body.items.length, 6);
        assert.ok(related.body.items.every(row => row._id !== product.id));
        assert.equal((await request('/api/products/' + shop.id)).body.length, 52);
    });
    it('ranks popular items across the full shop without changing the category totals', async () => {
        await Product.insertMany(Array.from({ length: 30 }, (_, i) => ({
            name: 'Tea ' + i, price: 15, category: 'Tea', shopId: shop.id, salesCount: i,
            isHidden: i === 29, inStock: i !== 28,
        })));
        const result = await request('/api/products/' + shop.id + '?paginated=true&popular=true');
        assert.equal(result.body.items.length, 6);
        assert.equal(result.body.items[0].name, 'Tea 27');
        assert.equal(result.body.nextCursor, null);
        assert.deepEqual(result.body.counts, { Tea: 29, Dairy: 1 });
    });
    it('rejects invalid pagination and hides suspended catalogues', async () => {
        const url = '/api/products/' + shop.id + '?paginated=true';
        for (const suffix of ['&limit=0', '&limit=25', '&cursor=bad', '&exclude=invalid', '&q=a&q=b']) {
            assert.equal((await request(url + suffix)).status, 400);
        }
        await Shop.updateOne({ _id: shop.id }, { isActive: false });
        assert.equal((await request(url)).status, 404);
    });
    it('finds villages, towns, postal codes and public shop landmarks without an upstream connection', async () => {
        await Shop.updateOne({ _id: shop.id }, { address: 'Ranipukhuri Udalguri Assam',
            location: { type: 'Point', coordinates: [92.057129, 26.634141] } });
        const original = global.fetch;
        let calls = 0;
        const stub = mock.method(global, 'fetch', async (url, options) => {
            if (!(url instanceof URL)) return original(url, options);
            calls++;
            throw new Error('offline');
        });
        try {
            const search = async q => (await request('/api/search/places?q=' + encodeURIComponent(q))).body;
            const reverse = '/api/search/places/reverse';
            const villagePin = { lat: 26.634141, lng: 92.057129 };
            const near = await request(reverse, villagePin);
            assert.match(near.body.area, /Near Local grocery.*Ranipukhuri/);
            assert.equal(near.body.inRange, true);
            assert.equal(near.headers.get('cache-control'), 'no-store');
            const town = await request(reverse, { lat: 24.82733, lng: 92.79787, shopId: shop.id });
            assert.match(town.body.area, /Silchar.*Assam/);
            assert.equal(town.body.inRange, false);
            assert.equal((await request(reverse, { lat: 99, lng: 0 })).status, 400);
            assert.equal((await request(reverse, { lat: 0, lng: 0 })).body.area, null);
            assert.deepEqual((await request('/api/search/places?local=1&q=Zztesttown')).body, []);
            const udalguri = await search('UDALGURI');
            assert.match(udalguri[0].label, /Udalguri, Assam/);
            assert.ok(Math.abs(udalguri[0].lat - 26.75) < 0.1);
            assert.match((await search('Silchar, Assam'))[0].label, /Silchar.*Assam/);
            assert.match((await search('Rowta'))[0].label, /Rowta.*Udalguri/);
            assert.match((await search('784509'))[0].label, /784509.*approximate/);
            const village = await search('Ranipukhuri');
            assert.ok(village.some(item => item.label.includes('Near Local grocery') &&
                item.lat === 26.634141 && item.lng === 92.057129));
            assert.equal(calls, 0);
        } finally { stub.mock.restore(); }
    });
    it('searches public areas on demand, caches responses and rejects phone numbers', async () => {
        const original = global.fetch;
        let calls = 0;
        const stub = mock.method(global, 'fetch', async (url, options) => {
            if (!(url instanceof URL)) return original(url, options);
            calls++;
            assert.equal(url.searchParams.get('countrycodes'), 'in');
            assert.equal(url.searchParams.get('q'), 'Zztesttown');
            return Response.json([{ lat: '26.75', lon: '92.1', display_name: 'Zztesttown, Assam' },
                { lat: '999', lon: 'invalid', display_name: 'Invalid' }]);
        });
        try {
            assert.equal((await request('/api/search/places?q=9876543210')).status, 400);
            const result = await request('/api/search/places?q=Zztesttown');
            assert.deepEqual(result.body, [{ lat: 26.75, lng: 92.1, label: 'Zztesttown, Assam' }]);
            assert.deepEqual((await request('/api/search/places?q=zztesttown')).body, result.body);
            assert.equal(calls, 1);
        } finally { stub.mock.restore(); }
    });
    it('limits search to shops serving the selected pin before counting results', async () => {
        await Shop.init();
        for (const term of ['Milk', 'Local']) {
            const key = term === 'Milk' ? 'products' : 'shops';
            const url = '/api/search?q=' + term;
            const near = await request(url + '&lat=0&lng=0');
            assert.equal(near.body.pagination[key].total, 1);
            const far = await request(url + '&lat=1&lng=0');
            assert.equal(far.body.pagination[key].total, 0);
            assert.equal((await request(url + '&lat=0')).status, 400);
        }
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
    it('matches private category IDs only within their shop and never matches raw IDs as labels', async () => {
        const local = await Category.create({ name: 'Local cheese', shopId: shop.id });
        await Product.create({ name: 'Paneer', category: local.id.toUpperCase(), shopId: shop.id, price: 15 });
        const other = await Shop.create({ name: 'Another', vendorId: buyer.id, address: 'Next road' });
        await Product.create({ name: 'Other', category: local._id, shopId: other.id, price: 9 });
        const result = await request('/api/search?q=cheese');
        assert.equal(result.body.pagination.products.total, 1);
        assert.equal(result.body.products[0].name, 'Paneer');
        assert.equal(result.body.products[0].category, 'Local cheese');
        assert.equal((await request('/api/search?q=' + local.id)).body.products.length, 0);
        const page = await request('/api/products/' + other.id + '?paginated=true');
        assert.equal(page.body.items[0].category, 'General');
    });
    it('does not truncate results when shop and category directories exceed the fast path', async () => {
        const stores = Array.from({ length: 1001 }, (_, i) => ({
            _id: new mongoose.Types.ObjectId(), name: 'Market ' + i, isActive: true, isOpen: true,
        }));
        await Shop.collection.insertMany(stores);
        const categories = stores.map(store => ({
            _id: new mongoose.Types.ObjectId(), name: 'Bakery', shopId: store._id,
        }));
        await Category.collection.insertMany(categories);
        await Product.create({ name: 'Bun', category: categories.at(-1)._id, shopId: stores.at(-1)._id, price: 10 });
        const result = await request('/api/search?q=Bakery');
        assert.equal(result.status, 200);
        assert.equal(result.body.pagination.products.total, 1);
        assert.equal(result.body.products[0].shopName, 'Market 1000');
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
