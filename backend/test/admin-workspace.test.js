const { describe, it, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const moment = require('moment-timezone');
const { startDatabase } = require('./helpers/database');

process.env.JWT_SECRET = 'muna-isolated-admin-tests';
const notificationPath = require.resolve('../utils/notificationService');
require.cache[notificationPath] = {
    id: notificationPath,
    filename: notificationPath,
    loaded: true,
    exports: {
        sendAndSaveNotification: async () => {},
        removeFcmToken: async () => {},
    },
};
const User = require('../models/User');
const Shop = require('../models/Shop');
const Product = require('../models/Product');
const Order = require('../models/Order');
const MasterProduct = require('../models/MasterProduct');
const ShopCategory = require('../models/ShopCategory');
const ItemCategory = require('../models/ItemCategory');
const VendorRequest = require('../models/VendorRequest');
const Settings = require('../models/Settings');
const AuditLog = require('../models/AuditLog');
const models = [
    User,
    Shop,
    Product,
    Order,
    MasterProduct,
    ShopCategory,
    ItemCategory,
    VendorRequest,
    Settings,
    AuditLog,
];
let server,
    baseUrl,
    closeDatabase,
    admin,
    customer,
    vendor,
    shop,
    product,
    category;
const request = async (user, url, method = 'GET', body) => {
    const token = user
        ? jwt.sign(
              { id: user.id, role: user.role, tv: user.tokenVersion },
              process.env.JWT_SECRET,
          )
        : '';
    const response = await fetch(baseUrl + url, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
        status: response.status,
        body: await response.json(),
        headers: response.headers,
    };
};
const form = (extra) => ({
    vendorName: customer.name,
    vendorEmail: customer.email,
    vendorPhone: customer.phone,
    shopName: 'New store',
    shopAddress: 'Test address',
    shopCategoryId: category.id,
    shopLat: 0,
    shopLng: 0,
    openTime: '09:00',
    closeTime: '21:00',
    ...extra,
});
const application = (extra) =>
    VendorRequest.create({
        userId: customer.id,
        name: customer.name,
        shopName: 'New store',
        phone: customer.phone,
        address: 'Test address',
        vendorEmail: customer.email,
        ...extra,
    });
const seedOrder = (extra) =>
    Order.create({
        shopId: shop.id,
        customerId: customer.id,
        items: [
            {
                productId: product.id,
                name: product.name,
                price: 20,
                quantity: 1,
            },
        ],
        totalAmount: 20,
        deliveryOtp: '1234',
        status: 'pending',
        deliveryLocation: { address: 'Test', lat: 0, lng: 0 },
        ...extra,
    });

describe('Connected admin workspace', { concurrency: false }, () => {
    before(async () => {
        closeDatabase = await startDatabase();
        await Promise.all(models.map((model) => model.init()));
        const app = express();
        app.use(express.json());
        app.use('/api/admin/catalog', require('../routes/adminCatalogRoutes'));
        app.use('/api/admin', require('../routes/adminRoutes'));
        app.use('/api/orders', require('../routes/orderRoutes'));
        app.use('/api/shops', require('../routes/shopRoutes'));
        app.use('/api/products', require('../routes/productRoutes'));
        app.use('/api/settings', require('../routes/settingsRoutes'));
        app.use(
            '/api/vendor-requests',
            require('../routes/vendorRequestRoutes'),
        );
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
        admin = await User.create({
            name: 'Admin',
            email: 'admin@example.invalid',
            phone: '9000000001',
            role: 'super_admin',
        });
        vendor = await User.create({
            name: 'Vendor',
            email: 'vendor@example.invalid',
            phone: '9000000002',
            role: 'vendor',
        });
        customer = await User.create({
            name: 'Customer',
            email: 'customer@example.invalid',
            phone: '9000000003',
            role: 'customer',
        });
        shop = await Shop.create({
            name: 'Existing store',
            address: 'Test',
            vendorId: vendor.id,
            location: { type: 'Point', coordinates: [0, 0] },
        });
        product = await Product.create({
            name: 'Regular milk',
            quantity: '1L',
            price: 20,
            category: 'Dairy',
            shopId: shop.id,
            salesCount: 1000,
        });
        category = await ShopCategory.create({ name: 'Grocery' });
    });
    it('guards every new admin read and exposes owner contacts only to admin', async () => {
        for (const url of [
            '/api/admin/overview',
            '/api/admin/shops/' + shop.id,
        ]) {
            assert.equal((await request(null, url)).status, 401);
            assert.equal((await request(vendor, url)).status, 403);
            assert.equal((await request(customer, url)).status, 403);
        }
        const detail = await request(admin, '/api/admin/shops/' + shop.id);
        assert.equal(detail.body.vendorId.email, vendor.email);
        assert.equal(detail.headers.get('cache-control'), 'private, no-store');
        assert.equal(
            (await request(null, '/api/shops/' + shop.id)).body.vendorId.email,
            undefined,
        );
        await Shop.updateOne({ _id: shop.id }, { isActive: false });
        assert.equal(
            (await request(null, '/api/shops/' + shop.id)).status,
            404,
        );
        assert.equal(
            (await request(admin, '/api/admin/shops/' + shop.id)).status,
            200,
        );
    });
    it('reports real queues and excludes archived/suspended shops from open counts', async () => {
        await Shop.create({
            name: 'Inactive',
            address: 'Test',
            vendorId: customer.id,
            isActive: false,
            isOpen: true,
        });
        await Shop.create({
            name: 'Archived',
            address: 'Test',
            vendorId: customer.id,
            archivedAt: new Date(),
            isOpen: true,
        });
        await application({ status: 'pending' });
        await application({ status: 'contacted' });
        await application({ status: 'approved', shopId: shop.id });
        await Product.create({
            name: 'Pending',
            category: 'General',
            price: 1,
            approvalStatus: 'pending',
            shopId: shop.id,
        });
        await MasterProduct.create({ name: 'Approved', status: 'approved' });
        await MasterProduct.create({
            name: 'Pending master',
            status: 'pending',
        });
        const date = moment.tz('Asia/Kolkata').format('YYYY-MM-DD');
        const noon = moment.tz(date + ' 12:00', 'Asia/Kolkata').toDate();
        await seedOrder({ createdAt: new Date(noon.getTime() - 86400000) });
        await seedOrder({ status: 'delivered', createdAt: noon });
        await seedOrder({ status: 'cancelled', createdAt: noon });
        const result = await request(admin, '/api/admin/overview?date=' + date);
        assert.equal(result.status, 200);
        assert.deepEqual(result.body.shops, {
            total: 2,
            active: 1,
            open: 1,
            inactive: 1,
        });
        assert.equal(result.body.requests.awaitingReview, 2);
        assert.equal(result.body.catalog.pendingProducts, 1);
        assert.equal(result.body.catalog.masterProducts, 1);
        assert.equal(result.body.orders.active, 1);
        const { recent } = result.body.orders;
        assert.equal(recent.length, 1);
        assert.equal(recent[0].status, 'pending');
        assert.equal(recent[0].vendorPhone, vendor.phone);
        assert.equal(recent[0].customerId, undefined);
        assert.equal(recent[0].deliveryOtp, undefined);
        assert.equal(result.body.orders.today, 2);
        assert.equal(result.body.reviewQueue.length, 2);
        assert.equal(
            (await request(admin, '/api/admin/overview?date=2026-99-99'))
                .status,
            400,
        );
    });
    it('filters and paginates orders before returning rows without delivery secrets', async () => {
        for (let i = 0; i < 3; i++) await seedOrder();
        const otherShop = await Shop.create({
            name: 'Other store',
            address: 'Test',
            vendorId: admin.id,
        });
        await seedOrder({ shopId: otherShop.id, status: 'delivered' });
        const result = await request(
            admin,
            '/api/orders/admin/all?paginated=true&date=all&status=active&shopId=' +
                shop.id +
                '&limit=2&page=2',
        );
        assert.equal(result.status, 200);
        assert.equal(result.body.pagination.total, 3);
        assert.equal(result.body.pagination.pages, 2);
        assert.equal(result.body.orders.length, 1);
        assert.equal(result.body.orders[0].shopId._id, shop.id);
        assert.equal(result.body.orders[0].deliveryOtp, undefined);
        assert.equal(result.body.orders[0].vendorPhone, vendor.phone);
        assert.equal(result.body.orders[0].shopId.vendorId, vendor.id);
        assert.equal(result.body.summary.active, 3);
        const search = await request(
            admin,
            '/api/orders/admin/all?paginated=true&date=all&search=' +
                customer.phone,
        );
        assert.equal(search.body.pagination.total, 4);
        assert.equal(
            (
                await request(
                    admin,
                    '/api/orders/admin/all?paginated=true&date=all&search=.*',
                )
            ).body.pagination.total,
            0,
        );
        assert.equal(
            (await request(admin, '/api/orders/admin/all?shopId=invalid'))
                .status,
            400,
        );
        assert.ok(
            Array.isArray((await request(admin, '/api/orders/admin/all')).body),
        );
    });
    it('rolls back owner promotion and approval when shop creation fails', async () => {
        const pending = await application();
        const failure = mock.method(Shop, 'create', async () => {
            throw new Error('Injected failure');
        });
        try {
            const result = await request(
                admin,
                '/api/admin/onboard',
                'POST',
                form({ requestId: pending.id }),
            );
            assert.equal(result.status, 500);
            assert.equal((await User.findById(customer.id)).role, 'customer');
            assert.equal(
                (await VendorRequest.findById(pending.id)).status,
                'pending',
            );
            assert.equal(await Shop.countDocuments(), 1);
        } finally {
            failure.mock.restore();
        }
    });
    it('validates category/geometry before changing an account', async () => {
        assert.equal(
            (
                await request(
                    admin,
                    '/api/admin/onboard',
                    'POST',
                    form({
                        shopCategoryId:
                            new mongoose.Types.ObjectId().toString(),
                    }),
                )
            ).status,
            400,
        );
        assert.equal(
            (
                await request(
                    admin,
                    '/api/admin/onboard',
                    'POST',
                    form({ shopLat: 99 }),
                )
            ).status,
            400,
        );
        assert.equal((await User.findById(customer.id)).role, 'customer');
        assert.equal(await Shop.countDocuments(), 1);
    });
    it('returns a linked shop after approval and prevents approval bypass/reopening', async () => {
        const pending = await application();
        assert.equal(
            (
                await request(
                    admin,
                    '/api/vendor-requests/' + pending.id + '/status',
                    'PUT',
                    { status: 'approved' },
                )
            ).status,
            400,
        );
        const result = await request(
            admin,
            '/api/admin/onboard',
            'POST',
            form({ requestId: pending.id }),
        );
        assert.equal(result.status, 201);
        const saved = await VendorRequest.findById(pending.id);
        assert.equal(saved.status, 'approved');
        assert.equal(String(saved.shopId), result.body.shop._id);
        assert.equal(
            (await Shop.findById(saved.shopId)).location.coordinates[0],
            0,
        );
        assert.equal(
            (
                await request(
                    admin,
                    '/api/vendor-requests/' + pending.id + '/status',
                    'PUT',
                    { status: 'pending' },
                )
            ).status,
            409,
        );
        const list = await request(admin, '/api/vendor-requests');
        assert.equal(list.body[0].shopId._id, result.body.shop._id);
    });
    it('serializes parallel onboarding even for an unchanged existing vendor', async () => {
        const owner = await User.create({
            name: 'New Vendor',
            email: 'new@example.invalid',
            phone: '9000000004',
            role: 'vendor',
        });
        const body = form({
            vendorName: owner.name,
            vendorEmail: owner.email,
            vendorPhone: owner.phone,
        });
        const results = await Promise.all(
            [1, 2].map(() =>
                request(admin, '/api/admin/onboard', 'POST', body),
            ),
        );
        assert.deepEqual(
            results.map((result) => result.status).sort(),
            [201, 409],
        );
        assert.equal(
            await Shop.countDocuments({ vendorId: owner.id, archivedAt: null }),
            1,
        );
    });
    it('counts and filters legacy/object-id categories across the whole catalogue', async () => {
        const cat = await ItemCategory.create({
            name: 'Dairy',
            shopId: shop.id,
            vendorId: vendor.id,
        });
        for (const value of [cat._id, cat.id, 'Dairy'])
            await Product.create({
                name: 'Milk variant',
                category: value,
                shopId: shop.id,
                price: 10,
            });
        const counts = await request(
            admin,
            '/api/admin/catalog/' + shop.id + '/categories',
        );
        assert.equal(counts.body[0].productCount, 4);
        const filtered = await request(
            admin,
            '/api/admin/catalog/' +
                shop.id +
                '/products?categoryId=' +
                cat.id +
                '&limit=1&page=2',
        );
        assert.equal(filtered.body.total, 4);
        assert.equal(filtered.body.products.length, 1);
        assert.equal(
            (
                await request(
                    admin,
                    '/api/admin/catalog/' +
                        shop.id +
                        '/products?categoryId=invalid',
                )
            ).status,
            400,
        );
    });
    it('updates overview counts after product approval', async () => {
        const pending = await Product.create({
            name: 'New pending product',
            price: 10,
            category: 'General',
            approvalStatus: 'pending',
            shopId: shop.id,
        });
        assert.equal(
            (await request(admin, '/api/admin/overview')).body.catalog
                .pendingProducts,
            1,
        );
        assert.equal(
            (
                await request(
                    admin,
                    '/api/admin/catalog/products/' + pending.id + '/approve',
                    'PUT',
                )
            ).status,
            200,
        );
        const overview = await request(admin, '/api/admin/overview');
        assert.equal(overview.body.catalog.pendingProducts, 0);
        assert.equal(overview.body.catalog.masterProducts, 1);
    });
    it('connects saved header/featured choices to real eligible storefront inventory', async () => {
        assert.equal(
            (await request(null, '/api/settings/navbar-message')).body
                .configured,
            false,
        );
        assert.equal(
            (
                await request(admin, '/api/settings/navbar-message', 'PUT', {
                    line1: 'Fresh local',
                    line2: 'From your shops',
                })
            ).status,
            200,
        );
        const header = await request(null, '/api/settings/navbar-message');
        assert.equal(header.body.configured, true);
        assert.equal(header.body.line1, 'Fresh local');
        assert.equal(
            (
                await request(customer, '/api/settings/navbar-message', 'PUT', {
                    line1: 'Wrong',
                    line2: 'Role',
                })
            ).status,
            403,
        );
        const master = await MasterProduct.create({
            name: 'Featured rice',
            quantity: '1 kg',
            price: 5,
            status: 'approved',
        });
        const featured = await Product.create({
            name: master.name,
            quantity: master.quantity,
            price: 15,
            category: 'General',
            shopId: shop.id,
        });
        assert.equal(
            (
                await request(admin, '/api/settings/featured-items', 'PUT', {
                    itemIds: [master.id],
                })
            ).status,
            200,
        );
        const list = await request(
            null,
            '/api/products/bestsellers?lat=0&lng=0',
        );
        assert.equal(list.status, 200);
        assert.equal(list.body[0]._id, featured.id);
        assert.notEqual(list.body[0]._id, master.id);
        await Product.updateOne({ _id: featured.id }, { isHidden: true });
        assert.equal(
            (
                await request(null, '/api/products/bestsellers?lat=0&lng=0')
            ).body.some((item) => item._id === featured.id),
            false,
        );
        assert.equal(
            (
                await request(admin, '/api/settings/featured-items', 'PUT', {
                    itemIds: ['invalid'],
                })
            ).status,
            400,
        );
        assert.equal(
            (await request(null, '/api/products/bestsellers?lat=999&lng=0'))
                .status,
            400,
        );
    });
    it('keeps configured features inside shop radius and availability rules', async () => {
        const farShop = await Shop.create({
            name: 'Too far',
            address: 'Test',
            vendorId: admin.id,
            location: { type: 'Point', coordinates: [0.1, 0] },
            deliverySettings: { maxRange: 1 },
        });
        const far = await Product.create({
            name: 'Far feature',
            quantity: '1 kg',
            price: 1,
            category: 'General',
            shopId: farShop.id,
            salesCount: 99999,
        });
        const master = await MasterProduct.create({
            name: far.name,
            quantity: far.quantity,
            status: 'approved',
        });
        await request(admin, '/api/settings/featured-items', 'PUT', {
            itemIds: [master.id],
        });
        const nearby = await request(
            null,
            '/api/products/bestsellers?lat=0&lng=0',
        );
        assert.equal(nearby.status, 200);
        assert.equal(
            nearby.body.some((item) => item._id === far.id),
            false,
        );
        for (const state of [
            { inStock: false },
            { approvalStatus: 'pending' },
            { isHidden: true },
        ]) {
            await Product.updateOne(
                { _id: product.id },
                {
                    inStock: true,
                    approvalStatus: 'approved',
                    isHidden: false,
                    ...state,
                },
            );
            assert.equal(
                (await request(null, '/api/products/bestsellers')).body.some(
                    (item) => item._id === product.id,
                ),
                false,
            );
        }
        await Product.updateOne(
            { _id: product.id },
            { inStock: true, approvalStatus: 'approved', isHidden: false },
        );
        await Shop.updateOne({ _id: shop.id }, { isActive: false });
        assert.equal(
            (await request(null, '/api/products/bestsellers')).body.some(
                (item) => item._id === product.id,
            ),
            false,
        );
    });
    it('matches literal SKU names and pack sizes while deduplicating master IDs', async () => {
        const selected = await MasterProduct.create({
            name: '$Milk',
            quantity: '1L',
            status: 'approved',
        });
        const matching = await Product.create({
            name: '$Milk',
            quantity: '1L',
            price: 10,
            category: 'Dairy',
            shopId: shop.id,
        });
        await Product.create({
            name: '$Milk',
            quantity: '2L',
            price: 20,
            category: 'Dairy',
            shopId: shop.id,
            salesCount: 9000,
        });
        const save = await request(
            admin,
            '/api/settings/featured-items',
            'PUT',
            { itemIds: [selected.id, selected.id] },
        );
        assert.deepEqual(save.body.data, [selected.id]);
        assert.equal(
            (await request(null, '/api/products/bestsellers')).body[0]._id,
            matching.id,
        );
        const pending = await MasterProduct.create({
            name: 'Unapproved template',
            status: 'pending',
        });
        assert.equal(
            (
                await request(admin, '/api/settings/featured-items', 'PUT', {
                    itemIds: [pending.id],
                })
            ).status,
            400,
        );
    });
});
