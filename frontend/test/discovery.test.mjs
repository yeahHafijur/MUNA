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

import { deliveryMap, parsePin, startPan } from '../src/utils/deliveryMap.js';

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

test('fixed camera drag, tap and pinch preserve pin direction and zoom bounds', () => {
    const point = { lat: 26, lng: 92 };
    const start = [{ x: 10, y: 10 }];
    const drag = startPan(point, 16, start);
    drag.update([{ x: 70, y: 70 }]);
    const result = drag.finish(0, 0);
    assert.ok(result.lat > point.lat && result.lng < point.lng);
    assert.ok(startPan(point, 16, start).finish(60, 60).lng > point.lng);
    const pinch = startPan(point, 18, [{ x: 10, y: 10 }, { x: 30, y: 10 }]);
    pinch.update([{ x: -20, y: 10 }, { x: 60, y: 10 }]);
    pinch.update(start);
    const end = pinch.finish(200, 200);
    assert.equal(end.zoom, 19);
    assert.ok(Math.abs(end.lng - point.lng) < 1e-8);
});
