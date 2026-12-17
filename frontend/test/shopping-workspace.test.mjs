import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CART_KEY,
    emptyCart,
    shopIdOf,
    normalizeCart,
    readCart,
    addCartItem,
    cartTotal,
    cartSignature,
} from '../src/utils/cartState.js';
import {
    categoryLabel,
    searchPage,
    searchParams,
} from '../src/utils/shopping.js';
import { accountReturnPath } from '../src/utils/accountWorkspace.js';
import { shouldPersistQuery } from '../src/utils/queryClient.js';
const shop = 'a'.repeat(24),
    otherShop = 'b'.repeat(24),
    id = 'c'.repeat(24),
    product = { _id: id, name: 'Milk', price: 0.1, shopId: { _id: shop } };
test('populated shop IDs behave as one store and replacing does not save an object ID', () => {
    const first = addCartItem(emptyCart(), product, product.shopId).cart;
    assert.equal(first.shopId, shop);
    assert.equal(addCartItem(first, product, shop).cart.items[0].quantity, 2);
    const other = { ...product, _id: 'd'.repeat(24), shopId: otherShop };
    assert.equal(
        addCartItem(first, other, otherShop).error,
        'DIFFERENT_SHOP_ERROR',
    );
    const replaced = addCartItem(first, other, { _id: otherShop }, true).cart;
    assert.equal(replaced.shopId, otherShop);
    assert.equal(replaced.items.length, 1);
    assert.equal(replaced.items[0].productId, other._id);
});
test('cart rejects unavailable, malformed, mismatched and over-limit additions', () => {
    for (const extra of [
        { inStock: false },
        { shopIsOpen: false },
        { _id: 'bad' },
        { price: -1 },
        { price: NaN },
        { price: null },
        { price: true },
        { price: '' },
    ])
        assert.ok(
            addCartItem(emptyCart(), { ...product, ...extra }, shop).error,
        );
    assert.equal(
        addCartItem(emptyCart(), product, otherShop).error,
        'INVALID_PRODUCT',
    );
    const full = normalizeCart({
        shopId: shop,
        items: [{ productId: id, name: 'Milk', price: 0.1, quantity: 50 }],
    });
    assert.equal(addCartItem(full, product, shop).error, 'LIMIT');
});
test('legacy cart storage is migrated and corrupt or unavailable storage cannot crash checkout', () => {
    const storage = {
        getItem: (key) =>
            ({
                cartShopId: shop,
                cartItems: JSON.stringify([
                    { productId: id, name: 'Milk', price: '10', quantity: 2 },
                ]),
            })[key] || null,
    };
    assert.equal(readCart(storage).items[0].price, 10);
    assert.deepEqual(readCart({ getItem: () => '{broken' }), emptyCart());
    assert.deepEqual(
        readCart({
            getItem: () => {
                throw new Error('denied');
            },
        }),
        emptyCart(),
    );
    assert.equal(
        readCart({
            getItem: (key) =>
                key === CART_KEY
                    ? JSON.stringify({
                          shopId: shop,
                          items: [{ productId: id, price: 10, quantity: 1 }],
                      })
                    : null,
        }).shopId,
        shop,
    );
});
test('normalization bounds quantities, merges duplicates and clears stale shop bindings on empty carts', () => {
    const rows = [
        { productId: id, name: 'Milk', price: 10, quantity: 30 },
        { productId: id, price: 10, quantity: 30 },
        { productId: 'bad', price: 5, quantity: 1 },
    ];
    const cart = normalizeCart({ shopId: shop, items: rows });
    assert.equal(cart.items.length, 1);
    assert.equal(cart.items[0].quantity, 50);
    assert.deepEqual(normalizeCart({ shopId: shop, items: [] }), emptyCart());
    assert.equal(shopIdOf({ bad: true }), null);
});
test('money arithmetic uses paise and cart signatures notice quantity or shop changes', () => {
    assert.equal(
        cartTotal([
            { price: 0.1, quantity: 1 },
            { price: 0.2, quantity: 1 },
        ]),
        0.3,
    );
    const cart = addCartItem(emptyCart(), product, shop).cart;
    assert.notEqual(
        cartSignature(cart),
        cartSignature(addCartItem(cart, product, shop).cart),
    );
});
test('search filters reset both page cursors without losing the search term', () => {
    const params = searchParams('q=Milk&page=3&shopPage=2&view=products', {
        available: true,
    });
    assert.equal(params.get('q'), 'Milk');
    assert.equal(params.get('page'), null);
    assert.equal(params.get('shopPage'), null);
    assert.equal(params.get('available'), 'true');
    for (const value of ['', '0', '-3', '1.5', '10001'])
        assert.equal(searchPage(value), 1);
    assert.equal(searchPage('2'), 2);
    assert.equal(categoryLabel({ _id: id }), '');
    assert.equal(categoryLabel(id), '');
});
test('checkout login returns stay internal and cart previews or pending attempts are never persisted', () => {
    assert.equal(accountReturnPath('/cart'), '/cart');
    assert.equal(accountReturnPath('/search'), '/search');
    assert.equal(accountReturnPath('//evil.invalid/cart'), '/');
    for (const key of ['cart-preview', 'pending-checkout', 'search'])
        assert.equal(
            shouldPersistQuery({
                queryKey: [key],
                state: { status: 'success' },
            }),
            false,
        );
});
