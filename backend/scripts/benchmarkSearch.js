// Run with node backend/scripts/benchmarkSearch.js. Uses an isolated, temporary mongod.
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { startDatabase } = require('../test/helpers/database');
const { globalSearch } = require('../controllers/searchController');
const Product = require('../models/Product');
const Shop = require('../models/Shop');
const Category = require('../models/ItemCategory');

async function benchmark() {
    const stop = await startDatabase();
    try {
        assert.equal(mongoose.connection.name, 'muna_test');
        assert.equal(mongoose.connection.host, '127.0.0.1');
        await Promise.all([Product.init(), Shop.init(), Category.init()]);
        const shops = Array.from({ length: 100 }, (_, i) => ({
            _id: new mongoose.Types.ObjectId(), name: 'Market ' + i,
            isActive: true, isOpen: true, category: 'Grocery',
        }));
        const category = new mongoose.Types.ObjectId();
        await Shop.collection.insertMany(shops);
        await Category.collection.insertOne({ _id: category, isGlobal: true, name: 'Grocery' });
        await Product.collection.insertMany(Array.from({ length: 10000 }, (_, i) => ({
            name: (i % 100 === 0 ? 'Milk ' : 'Rice ') + i, category,
            approvalStatus: 'approved', shopId: shops[i % 100]._id, inStock: true, price: 44,
        })));
        for (const [q, expected] of [['Milk', 100], ['zznomatch', 0], ['Rice', 9900], ['Grocery', 10000]]) {
            const times = [];
            for (let round = 0; round < 4; round++) {
                const start = performance.now();
                const result = await globalSearch({ query: { q } }, {
                    set() {},
                    status(code) { throw new Error('Search failed with HTTP ' + code); },
                    json(data) { return data; },
                });
                if (round) times.push(Math.round(performance.now() - start));
                assert.equal(result.pagination.products.total, expected);
                assert.equal(result.products.length, Math.min(expected, 20));
                assert.ok(result.products.every(row => row.category === 'Grocery' && row.shopName));
            }
            times.sort((a, b) => a - b);
            console.log(q, expected, 'matches, median', times[1], 'ms', times);
        }
    } finally {
        await stop();
    }
}

benchmark().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
