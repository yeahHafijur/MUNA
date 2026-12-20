const { describe, it, before, after, beforeEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { startDatabase } = require("./helpers/database");

process.env.JWT_SECRET = "muna-isolated-vendor-tests";
const notificationPath = require.resolve("../utils/notificationService");
require.cache[notificationPath] = {
  id: notificationPath,
  filename: notificationPath,
  loaded: true,
  exports: {
    sendAndSaveNotification: async () => {},
    removeFcmToken: async () => {},
  },
};
const User = require("../models/User");
const Shop = require("../models/Shop");
const Product = require("../models/Product");
const MasterProduct = require("../models/MasterProduct");
const ItemCategory = require("../models/ItemCategory");
const Order = require("../models/Order");
const Feedback = require('../models/VendorFeedback');
const models = [Feedback, User, Shop, Product, MasterProduct, ItemCategory, Order];
let server,
  baseUrl,
  closeDatabase,
  vendor,
  other,
  customer,
  shop,
  otherShop,
  globalCategory,
  category,
  foreignCategory;
const request = async (user, path, method = "GET", body) => {
  const token = user
    ? jwt.sign(
        { id: user.id, role: user.role, tv: user.tokenVersion },
        process.env.JWT_SECRET,
      )
    : null;
  const response = await fetch(baseUrl + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    body: await response.json(),
    headers: response.headers,
  };
};
const product = (extra) =>
  Product.create({
    name: "Milk",
    quantity: "1L",
    price: 30,
    category: category.id,
    shopId: shop.id,
    ...extra,
  });
const master = (extra) =>
  MasterProduct.create({
    name: "Milk",
    quantity: "1L",
    price: 30,
    category: "Dairy",
    status: "approved",
    ...extra,
  });
const order = (extra) =>
  Order.create({
    shopId: shop.id,
    customerId: customer.id,
    items: [],
    totalAmount: 30,
    deliveryLocation: { address: "Test", lat: 0, lng: 0 },
    deliveryOtp: "1234",
    ...extra,
  });

describe("Connected vendor workspace", { concurrency: false }, () => {
  before(async () => {
    closeDatabase = await startDatabase();
    await Promise.all(models.map((model) => model.init()));
    const app = express();
    app.use(express.json());
    app.use("/api/orders", require("../routes/orderRoutes"));
    app.use("/api/products", require("../routes/productRoutes"));
    app.use("/api/master-products", require("../routes/masterProductRoutes"));
    app.use("/api/categories", require("../routes/categoryRoutes"));
    app.use("/api/shops", require("../routes/shopRoutes"));
    app.use((error, req, res, next) =>
      res.status(500).json({ message: error.message }),
    );
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = "http://127.0.0.1:" + server.address().port;
  });
  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (closeDatabase) await closeDatabase();
  });
  beforeEach(async () => {
    assert.equal(mongoose.connection.name, "muna_test");
    assert.equal(mongoose.connection.host, "127.0.0.1");
    await Promise.all(models.map((model) => model.deleteMany({})));
    vendor = await User.create({
      name: "Vendor",
      email: "vendor@example.invalid",
      phone: "9000000001",
      role: "vendor",
    });
    other = await User.create({
      name: "Other vendor",
      email: "other@example.invalid",
      phone: "9000000002",
      role: "vendor",
    });
    customer = await User.create({
      name: "Customer",
      email: "customer@example.invalid",
      phone: "9000000003",
    });
    shop = await Shop.create({
      name: "My shop",
      address: "Test",
      vendorId: vendor.id,
      location: { type: "Point", coordinates: [0, 0] },
    });
    otherShop = await Shop.create({
      name: "Other shop",
      address: "Test",
      vendorId: other.id,
      location: { type: "Point", coordinates: [0, 0] },
    });
    globalCategory = await ItemCategory.create({
      name: "Global dairy",
      isGlobal: true,
    });
    category = await ItemCategory.create({
      name: "Dairy",
      shopId: shop.id,
      vendorId: vendor.id,
    });
    foreignCategory = await ItemCategory.create({
      name: "Foreign",
      shopId: otherShop.id,
      vendorId: other.id,
    });
  });
  it("guards vendor reads and mutations before loading private data", async () => {
    for (const path of [
      "/api/products/vendor/catalog?paginated=true",
      "/api/orders/vendor",
      "/api/orders/vendor/stats",
    ]) {
      assert.equal((await request(null, path)).status, 401);
      assert.equal((await request(customer, path)).status, 403);
    }
    assert.equal(
      (
        await request(customer, "/api/products/import-multiple", "POST", {
          masterProductIds: [],
        })
      ).status,
      403,
    );
  });
  it("keeps the legacy array contract and paginates the complete scoped catalogue", async () => {
    await Product.insertMany(
      Array.from({ length: 505 }, (_, index) => ({
        name: "Item " + index,
        price: 10,
        category: category.id,
        shopId: shop.id,
      })),
    );
    await product({ name: "Other shop item", shopId: otherShop.id });
    const legacy = await request(vendor, "/api/products/vendor/catalog");
    assert.ok(Array.isArray(legacy.body));
    const response = await request(
      vendor,
      "/api/products/vendor/catalog?paginated=true&page=26&limit=20",
    );
    assert.equal(response.status, 200);
    assert.equal(response.body.pagination.total, 505);
    assert.equal(response.body.products.length, 5);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.ok(response.body.products.every((item) => item.shopId === shop.id));
  });
  it("counts legacy category references and accepts only global or owned filters", async () => {
    await product({ category: category._id });
    await product({ category: category.id });
    await product({ category: category.name });
    await product({ category: globalCategory.id });
    const result = await request(
      vendor,
      "/api/products/vendor/catalog?paginated=true&categoryId=" + category.id,
    );
    assert.equal(result.body.products.length, 3);
    assert.equal(
      result.body.categories.find((c) => c._id === category.id).count,
      3,
    );
    assert.equal(
      (
        await request(
          vendor,
          "/api/products/vendor/catalog?paginated=true&categoryId=" +
            globalCategory.id,
        )
      ).body.pagination.total,
      1,
    );
    assert.equal(
      (
        await request(
          vendor,
          "/api/products/vendor/catalog?paginated=true&categoryId=" +
            foreignCategory.id,
        )
      ).status,
      400,
    );
  });
  it("filters actual stock, moderation and hidden state without regex expansion", async () => {
    await product({
      name: "Milk [1]",
      inStock: false,
      approvalStatus: "pending",
    });
    await product({ name: "Milk 1", isHidden: true });
    const exact = await request(
      vendor,
      "/api/products/vendor/catalog?paginated=true&search=" +
        encodeURIComponent("[1]"),
    );
    assert.equal(exact.body.pagination.total, 1);
    for (const status of ["out_of_stock", "pending", "hidden"])
      assert.equal(
        (
          await request(
            vendor,
            "/api/products/vendor/catalog?paginated=true&status=" + status,
          )
        ).body.pagination.total,
        1,
      );
    assert.equal(
      (
        await request(
          vendor,
          "/api/products/vendor/catalog?paginated=true&status=invalid",
        )
      ).status,
      400,
    );
  });
  it("returns full scoped queue counts and history excludes unresolved orders", async () => {
    await order({ status: "pending" });
    await order({ status: "preparing" });
    await order({ status: "delivered" });
    await order({ status: "cancelled" });
    await order({ shopId: otherShop.id });
    const stats = await request(vendor, "/api/orders/vendor/stats");
    assert.equal(stats.body.liveOrders, 2);
    assert.equal(stats.body.orders.pending, 1);
    assert.equal(stats.body.orders.preparing, 1);
    const history = await request(
      vendor,
      "/api/orders/vendor?status=history&limit=1",
    );
    assert.equal(history.body.pagination.total, 2);
    assert.equal(history.body.orders.length, 1);
    assert.ok(
      ["delivered", "cancelled"].includes(history.body.orders[0].status),
    );
    assert.equal(history.body.orders[0].deliveryOtp, undefined);
  });
  it("imports once across parallel requests and takes pack quantity from approved masters", async () => {
    const item = await master();
    const body = { masterProductIds: [item.id, item.id] };
    const responses = await Promise.all([
      request(vendor, "/api/products/import-multiple", "POST", body),
      request(vendor, "/api/products/import-multiple", "POST", body),
    ]);
    assert.ok(responses.every((result) => [200, 201].includes(result.status)));
    assert.equal(
      responses.reduce((sum, result) => sum + result.body.imported, 0),
      1,
    );
    const rows = await Product.find({ shopId: shop.id });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].quantity, "1L");
    assert.equal(String(rows[0].masterProductId), item.id);
  });
  it("skips existing legacy SKUs but imports different packs and keeps zero-price stock unavailable", async () => {
    await product({ name: " milk ", quantity: "1l" });
    const same = await master();
    const pack = await master({ quantity: "500ml", price: 0 });
    const result = await request(
      vendor,
      "/api/products/import-multiple",
      "POST",
      { masterProductIds: [same.id, pack.id] },
    );
    assert.equal(result.status, 201);
    assert.equal(result.body.imported, 1);
    assert.equal(result.body.skipped, 1);
    assert.equal(result.body.products[0].inStock, false);
    assert.equal(result.body.products[0].quantity, "500ml");
  });
  it("rejects changed approval sets and rolls back partial import failures", async () => {
    const approved = await master({ category: 'New import category' });
    const pending = await master({ name: "Pending", status: "pending" });
    const stale = await request(
      vendor,
      "/api/products/import-multiple",
      "POST",
      { masterProductIds: [approved.id, pending.id] },
    );
    assert.equal(stale.status, 409);
    assert.equal(await Product.countDocuments(), 0);
    assert.equal(await ItemCategory.countDocuments({ name: 'New import category' }), 0);
    const spy = mock.method(Product, "insertMany", async () => {
      throw new Error("Injected failure");
    });
    try {
      assert.equal(
        (
          await request(vendor, "/api/products/import-multiple", "POST", {
            masterProductIds: [approved.id],
          })
        ).status,
        500,
      );
    } finally {
      spy.mock.restore();
    }
    assert.equal(await Product.countDocuments(), 0);
    assert.equal(await ItemCategory.countDocuments({ name: 'New import category' }), 0);
    assert.equal((await Shop.findById(shop.id)).__v, shop.__v);
    assert.equal(
      (
        await request(vendor, "/api/products/import-multiple", "POST", {
          masterProductIds: ["not-an-id"],
        })
      ).status,
      400,
    );
  });
  it('connects imported items to owned/global categories and creates missing shop categories', async () => {
    const items = await Promise.all([master({ name: 'Own category item', category: category.name }), master({ name: 'Global category item', category: globalCategory.name }), master({ name: 'New category item', category: 'Pantry' })]);
    const response = await request(vendor, '/api/products/import-multiple', 'POST', { masterProductIds: items.map(item => item.id) });
    assert.equal(response.status, 201);
    const pantry = await ItemCategory.findOne({ name: 'Pantry', shopId: shop.id });
    assert.ok(pantry); assert.equal(String(pantry.vendorId), vendor.id);
    const expected = [category.id, globalCategory.id, pantry.id];
    for (let index = 0; index < items.length; index++) {
      const row = await Product.findOne({ masterProductId: items[index].id });
      assert.equal(String(row.category), expected[index]);
    }
  });
  it("cannot edit another store or assign its categories, and identity edits return to review", async () => {
    const item = await product();
    const foreign = await product({ shopId: otherShop.id });
    assert.equal(
      (
        await request(vendor, "/api/products/" + foreign.id, "PUT", {
          price: 1,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request(vendor, "/api/products/" + item.id, "PUT", {
          categoryId: foreignCategory.id,
        })
      ).status,
      400,
    );
    const stock = await request(vendor, "/api/products/" + item.id, "PUT", {
      price: 25,
      inStock: false,
      approvalStatus: "approved",
      isHidden: false,
    });
    assert.equal(stock.status, 200);
    assert.equal(stock.body.approvalStatus, "approved");
    const identity = await request(vendor, "/api/products/" + item.id, "PUT", {
      name: "Changed identity",
      approvalStatus: "approved",
    });
    assert.equal(identity.body.approvalStatus, "pending");
    assert.equal(
      (await request(vendor, "/api/products/" + item.id, "PUT", { price: -1 }))
        .status,
      400,
    );
  });
  it("protects assigned legacy categories and platform categories", async () => {
    await product({ category: category.name });
    assert.equal(
      (await request(vendor, "/api/categories/" + category.id, "DELETE"))
        .status,
      400,
    );
    assert.equal(
      (await request(vendor, "/api/categories/" + globalCategory.id, "DELETE"))
        .status,
      403,
    );
    assert.equal(
      (
        await request(vendor, "/api/categories/" + foreignCategory.id, "PUT", {
          name: "Changed",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request(vendor, "/api/categories/reorder/bulk", "PUT", {
          orderedIds: [category.id, foreignCategory.id],
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request(vendor, "/api/categories/reorder/bulk", "PUT", {
          orderedIds: [category.id, category.id],
        })
      ).status,
      400,
    );
  });
  it("renames shop categories without losing their legacy product assignments", async () => {
    const legacy = await product({ category: category.name });
    assert.equal(
      (
        await request(vendor, "/api/categories/" + category.id, "PUT", {
          name: "Fresh dairy",
        })
      ).status,
      200,
    );
    assert.equal(
      String((await Product.findById(legacy.id)).category),
      category.id,
    );
    const result = await request(
      vendor,
      "/api/products/vendor/catalog?paginated=true&categoryId=" + category.id,
    );
    assert.equal(result.body.pagination.total, 1);
    assert.equal(
      result.body.categories.find((c) => c._id === category.id).name,
      "Fresh dairy",
    );
  });
  it('rolls back category renaming when legacy assignment updates fail', async () => {
    const legacy = await product({ category: category.name });
    const spy = mock.method(Product, 'updateMany', async () => { throw new Error('Injected category failure'); });
    try { assert.equal((await request(vendor, '/api/categories/' + category.id, 'PUT', { name: 'New name' })).status, 500); }
    finally { spy.mock.restore(); }
    assert.equal((await ItemCategory.findById(category.id)).name, 'Dairy');
    assert.equal((await Product.findById(legacy.id)).category, 'Dairy');
  });
  it("saves only the minimum order from the legacy Merchant Hub rules form", async () => {
    const path = "/api/shops/" + shop.id;
    const rates = { minimumCharge: 25, minimumDistance: 2, chargePerKm: 4, maxRange: 9 };
    await Shop.updateOne({ _id: shop.id }, { $set: { deliverySettings: { ...rates, minOrderAmount: 50 } } });
    const deliverySettings = { minOrderAmount: 2000, minimumCharge: 100, chargePerKm: 0, maxRange: 5 };
    assert.equal((await request(other, path, "PUT", { deliverySettings })).status, 403);
    assert.equal((await request(vendor, path, "PUT", {
      deliverySettings: { ...deliverySettings, minOrderAmount: -1 },
    })).status, 400);
    const result = await request(vendor, path, "PUT", { deliverySettings });
    assert.equal(result.status, 200);
    const saved = await Shop.findById(shop.id);
    for (const [key, value] of Object.entries({ ...rates, minOrderAmount: 2000 })) {
      assert.equal(saved.deliverySettings[key], value);
      assert.equal(result.body.deliverySettings[key], value);
    }
  });

  it("reserves per-shop delivery fees and range for super admins", async () => {
    const admin = await User.create({
      name: "Admin", email: "admin@example.invalid", phone: "9000000004", role: "super_admin",
    });
    const path = "/api/shops/" + shop.id;
    const rates = { maxRange: 8, minimumCharge: 15, minimumDistance: 2, chargePerKm: 4.5 };
    for (const [key, value] of Object.entries(rates)) {
      const denied = await request(vendor, path, "PUT", {
        deliverySettings: { minOrderAmount: 80, [key]: value },
      });
      assert.equal(denied.status, 403);
    }
    assert.equal((await Shop.findById(shop.id)).deliverySettings.minOrderAmount, 0);
    for (const invalid of [null, [], { maxRange: 0 }, { minimumCharge: -1 },
      { minimumDistance: null }, { chargePerKm: "abc" }, { unknown: 1 }]) {
      assert.equal((await request(admin, path, "PUT", { deliverySettings: invalid })).status, 400);
    }
    assert.equal((await request(admin, path, "PUT", { deliverySettings: rates })).status, 200);
    assert.equal((await request(vendor, path, "PUT", {
      deliverySettings: { minOrderAmount: 125 },
    })).status, 200);
    const directory = await request(admin, "/api/shops/admin/all");
    assert.equal(directory.status, 200);
    const saved = directory.body.find(row => row._id === shop.id).deliverySettings;
    assert.deepEqual(saved, { ...rates, minOrderAmount: 125 });
    assert.equal(directory.body.find(row => row._id === otherShop.id).deliverySettings.maxRange, 5);
    assert.equal((await request(admin, path, "PUT", { deliverySettings: { minimumCharge: 0 } })).status, 200);
    const updated = await Shop.findById(shop.id);
    assert.equal(updated.deliverySettings.maxRange, 8);
    assert.equal(updated.deliverySettings.minOrderAmount, 125);
    assert.equal(updated.deliverySettings.minimumCharge, 0);
  });
  it('keeps editable feedback private to the customer and the correct vendor after delivery', async () => {
    const path = '/api/shops/' + shop.id + '/feedback';
    const write = body => request(customer, path, 'PUT', body);
    assert.equal((await request(null, path)).status, 401);
    await order({ status: 'pending' });
    assert.equal((await write({ rating: 5 })).status, 403);
    await order({ status: 'delivered' });
    assert.equal((await request(customer, path)).body.eligible, true);
    assert.equal((await write({ rating: 3, productId: shop.id })).status, 400);
    assert.equal((await write({ rating: 6 })).status, 400);
    assert.equal((await write({ rating: 4, comment: 'a'.repeat(501) })).status, 400);
    assert.equal((await write({ rating: 3, comment: 'Late delivery' })).status, 200);
    assert.equal((await write({ rating: 4, comment: '  Helpful staff  ' })).status, 200);
    assert.equal((await request(other, path)).status, 404);
    assert.equal((await request(vendor, path, 'PUT', { rating: 5 })).status, 403);
    const { entries } = (await request(vendor, path)).body;
    assert.equal(entries.length, 1);
    assert.equal(entries[0].comment, 'Helpful staff');
    assert.equal(entries[0].rating, 4);
    assert.equal(entries[0].customerId, undefined);
    assert.equal((await request(customer, path)).body.feedback.rating, 4);
    assert.equal((await request(customer, '/api/shops/' + otherShop.id + '/feedback')).body.eligible, false);
  });
  it("validates opening schedules and delivery rules without changing platform suspension", async () => {
    for (const schedule of [
      { enabled: true, openTime: "25:00" },
      { timezone: "Not/AZone" },
      { enabled: true, openTime: "09:00", closeTime: "09:00" },
    ]) {
      assert.equal(
        (
          await request(vendor, "/api/shops/" + shop.id, "PUT", {
            autoSchedule: schedule,
          })
        ).status,
        400,
      );
    }
    assert.equal(
      (
        await request(vendor, "/api/shops/" + shop.id, "PUT", {
          deliverySettings: { maxRange: -1 },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request(vendor, "/api/shops/" + shop.id, "PUT", {
          isActive: true,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request(vendor, "/api/shops/" + shop.id, "PUT", {
          autoSchedule: {
            enabled: true,
            openTime: "21:00",
            closeTime: "06:00",
          },
        })
      ).status,
      200,
    );
  });
  it("paginates only approved Godown search results while preserving old callers", async () => {
    await master();
    await master({ name: "Hidden pending", status: "pending" });
    const paged = await request(
      vendor,
      "/api/master-products?status=approved&paginated=true&limit=1",
    );
    assert.equal(paged.body.pagination.total, 1);
    assert.deepEqual(paged.body.categories, ["Dairy"]);
    const legacy = await request(
      vendor,
      "/api/master-products?status=approved",
    );
    assert.ok(Array.isArray(legacy.body));
  });
});
