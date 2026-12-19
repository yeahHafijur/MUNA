import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { repeatItems, repeatQuote } from '../src/utils/repeatOrder.js';
import { optimizeImage } from '../src/utils/imageUtils.js';
import { normalizeCart } from '../src/utils/cartState.js';

test('Buy Again keeps original quantities, skips deleted products and uses current prices', () => {
    const productId = 'a'.repeat(24), shopId = 'b'.repeat(24);
    const items = repeatItems([
        { productId: { _id: productId }, quantity: 3, price: 10 },
        { productId: null, quantity: 2 },
        { productId: 'c'.repeat(24), quantity: 1 },
    ]);
    assert.deepEqual(items, [{ productId, quantity: 3 }, { productId: 'c'.repeat(24), quantity: 1 }]);
    const { available, total } = repeatQuote([
        { ...items[0], name: 'Milk', available: true, price: 12.35 },
        { ...items[1], available: false, price: 30 },
    ]);
    assert.equal(total, 3705);
    const next = normalizeCart({ shopId, items: available });
    assert.equal(next.items.length, 1);
    assert.equal(next.items[0].quantity, 3);
    assert.equal(next.items[0].price, 12.35);
});

test('low data changes supported images without rewriting local or previously resized URLs', () => {
    const src = 'https://res.cloudinary.com/shop/image/upload/v1/milk.png';
    const small = optimizeImage(src, 220, true);
    assert.match(small, /q_auto:low,w_220/);
    assert.match(optimizeImage(src, 480), /q_auto,w_480/);
    assert.equal(optimizeImage(small, 200, true), small);
    assert.equal(optimizeImage('/milk.png', 200, true), '/milk.png');
});

test('shopping translations are complete and identical across both clients', () => {
    const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
    const web = read('../src/utils/strings.json');
    assert.deepEqual(web, read('../../muna-app/src/utils/strings.json'));
    for (const [key, entries] of Object.entries(web)) {
        assert.equal(key, key.trim());
        assert.equal(entries.length, 3);
        assert.ok(entries.every(label => label.trim().length > 0));
    }
    for (const key of ['Buy Again', 'Continue to delivery', 'Low-data mode', 'Order sound', 'Frequently Ordered'])
        assert.ok(web[key]);
});
