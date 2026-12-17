import test from 'node:test';
import assert from 'node:assert/strict';
import {
    appendMessage,
    mergeMessages,
    listingState,
    timeLeft,
    otherParticipant,
    marketParams,
    marketPage,
    fetchMarketJSON,
} from '../src/utils/marketplace.js';
import { accountReturnPath } from '../src/utils/accountWorkspace.js';
import { shouldPersistQuery } from '../src/utils/queryClient.js';
test('expired and sold listings cannot be represented as active', () => {
    const now = Date.now();
    assert.equal(
        listingState({ status: 'active', expiresAt: new Date(now - 1) }, now),
        'expired',
    );
    assert.equal(
        listingState(
            { status: 'soldout', expiresAt: new Date(now + 9999) },
            now,
        ),
        'soldout',
    );
    assert.equal(timeLeft('invalid', now), 'Expired');
    assert.equal(timeLeft(new Date(now + 3600000), now), '1h 0m left');
});
test('socket and HTTP acknowledgements do not duplicate a committed message', () => {
    const message = { _id: 'one', text: 'Hi' },
        data = { pages: [{ messages: [] }], pageParams: [null] };
    const once = appendMessage(data, message);
    assert.equal(appendMessage(once, message), once);
    assert.deepEqual(
        mergeMessages([
            { messages: [{ _id: 'new' }] },
            { messages: [{ _id: 'old' }, { _id: 'new' }] },
        ]).map((row) => row._id),
        ['old', 'new'],
    );
});
test('conversation identity uses real buyer/seller fields and tolerates deleted accounts', () => {
    const seller = { _id: 's', name: 'Seller' };
    assert.equal(
        otherParticipant({ buyerId: { _id: 'b' }, sellerId: seller }, 'b'),
        seller,
    );
    assert.equal(
        otherParticipant({ buyerId: { _id: 'b' }, sellerId: null }, 'b'),
        null,
    );
});
test('market filters reset page without losing search and support explicit pagination', () => {
    const changed = marketParams(
        new URLSearchParams('page=3&q=Milk&radius=10'),
        { radius: 25 },
    );
    assert.equal(changed.get('page'), null);
    assert.equal(changed.get('q'), 'Milk');
    assert.equal(marketParams(changed, { page: 2 }).get('page'), '2');
    for (const value of ['NaN', 'Infinity', '-2', '1.4'])
        assert.equal(marketPage(value), 1);
});
test('market and chat private/geo caches are excluded from persistence', () => {
    for (const key of [
        'market-location',
        'market-nearby',
        'market-owned',
        'market-messages',
        'market-chats',
    ])
        assert.equal(
            shouldPersistQuery({
                queryKey: [key],
                state: { status: 'success' },
            }),
            false,
        );
});
test('market sign-in returns only to known local routes', () => {
    const id = 'a'.repeat(24);
    for (const path of [
        '/daily-market',
        '/daily-market/post',
        '/daily-market/mine',
        '/daily-market/item/' + id,
        '/chat',
        '/chat/' + id,
    ])
        assert.equal(accountReturnPath(path), path);
    for (const path of [
        '//evil.invalid',
        '/chat/../admin',
        '/daily-market//evil',
        '/daily-market?redirect=https://evil.invalid',
    ])
        assert.equal(accountReturnPath(path), '/');
});
test('market writes use cookie authentication and retain server errors', async (t) => {
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(options.credentials, 'include');
        return {
            ok: false,
            status: 410,
            json: async () => ({ message: 'Listing expired' }),
        };
    });
    await assert.rejects(
        fetchMarketJSON('/api/chat/sessions', { method: 'POST' }),
        (error) => error.status === 410 && error.message === 'Listing expired',
    );
});
