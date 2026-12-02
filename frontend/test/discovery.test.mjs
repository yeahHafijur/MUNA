import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haversine, storeCategory } from '../src/utils/homeUtils.js';

test('zero coordinates are valid for store distance calculations', () => {
    assert.equal(haversine(0, 0, 0, 0), 0);
    assert.ok(Math.abs(haversine(0, 0, 0, 1) - 111.195) < 0.01);
});
test('invalid and out-of-range coordinates do not make a store serviceable', () => {
    assert.equal(haversine(null, 0, 0, 0), Infinity);
    assert.equal(haversine(91, 0, 0, 0), Infinity);
    assert.equal(haversine(0, 0, 0, NaN), Infinity);
});
test('legacy category spellings share one display filter', () => {
    assert.equal(storeCategory('Resturent '), 'Restaurant');
    assert.equal(storeCategory(' restaurant '), 'Restaurant');
    assert.equal(storeCategory('Groceries'), 'Grocery');
    assert.equal(storeCategory('  Fresh   Produce '), 'Fresh Produce');
});
