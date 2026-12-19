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

import { deliveryMap, parsePin } from '../src/utils/deliveryMap.js';

test('delivery map preserves centre, longitude direction and valid pasted pins', () => {
    const pin = parsePin('26.754, 92.106');
    assert.deepEqual(pin, { lat: 26.754, lng: 92.106 });
    assert.equal(parsePin('91, 181'), null);
    assert.equal(parsePin('abc,0'), null);
    assert.deepEqual(parsePin('0,0'), { lat: 0, lng: 0 });
    const map = deliveryMap(pin, 17, 360, 220);
    assert.ok(Math.abs(map.move(0, 0).lat - pin.lat) < 1e-8);
    assert.ok(Math.abs(map.move(0, 0).lng - pin.lng) < 1e-8);
    assert.ok(map.move(50, 50).lng > pin.lng);
    assert.ok(map.move(50, 50).lat < pin.lat);
    assert.ok(map.tiles.length > 0 && map.tiles.length <= 6);
});
