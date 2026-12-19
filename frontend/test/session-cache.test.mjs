import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QueryObserver } from '@tanstack/react-query';
import { queryClient, shouldPersistQuery, clearSessionQueries } from '../src/utils/queryClient.js';

test('only successful public resources can be persisted', () => {
    for (const key of ['customer-orders', 'vendor-orders', 'my-shop', 'wishlist', 'activeOrder', 'chatMessages', 'admin-hub-stats']) {
        assert.equal(shouldPersistQuery({ queryKey: [key], state: { status: 'success' } }), false, key);
    }
    assert.equal(shouldPersistQuery({ queryKey: ['shops'], state: { status: 'success' } }), true);
    for (const key of ['shops', 'featured-products', 'destination', 'delivery-quote']) {
        assert.equal(shouldPersistQuery({ queryKey: [key, 0, 92], state: { status: 'success' } }), false);
    }
    assert.equal(shouldPersistQuery({ queryKey: ['shops'], state: { status: 'error' } }), false);
});

test('account cleanup removes the previous account order cache', async () => {
    queryClient.setQueryData(['customer-orders'], [{ _id: 'account-a-order', deliveryOtp: '1234' }]);
    await clearSessionQueries();
    const observer = new QueryObserver(queryClient, { queryKey: ['customer-orders'],
        queryFn: async () => [{ _id: 'account-b-order' }], staleTime: 120000 });
    assert.equal(observer.getCurrentResult().data, undefined);
    observer.destroy();
    queryClient.clear();
});

test('a late response from an old session cannot refill the cleared cache', async () => {
    let resolveOldRequest;
    const request = queryClient.fetchQuery({ queryKey: ['customer-orders'], queryFn: () => new Promise(resolve => { resolveOldRequest = resolve; }) });
    const cancelled = assert.rejects(request);
    await clearSessionQueries();
    resolveOldRequest([{ _id: 'account-a-order' }]);
    await cancelled;
    assert.equal(queryClient.getQueryData(['customer-orders']), undefined);
});
