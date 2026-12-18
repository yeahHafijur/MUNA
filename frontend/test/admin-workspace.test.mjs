import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    vendorOrderContact,
    adminGroups,
    adminPage,
    adminToday,
    adminPageNumber,
    adminShopPath,
    invalidateAdminWorkspace,
    fetchAdminJSON,
} from '../src/utils/adminWorkspace.js';
import { shouldPersistQuery } from '../src/utils/queryClient.js';

test('every admin section has one stable navigation destination', () => {
    const paths = adminGroups.flatMap((group) =>
        group.items.map((item) => item.path),
    );
    assert.equal(new Set(paths).size, 11);
    for (const path of paths) assert.ok(adminPage(path).label);
    assert.equal(adminPage('/admin/catalog/abc').parent, '/admin/shops');
    assert.equal(adminPage('/admin/catalog/abc').group, 'Shops');
});

test('shop links retain explicit scope and include older active orders', () => {
    assert.equal(adminShopPath('abc'), '/admin/catalog/abc');
    const url = new URL(adminShopPath('abc', 'orders'), 'https://muna.invalid');
    assert.equal(url.searchParams.get('shopId'), 'abc');
    assert.equal(url.searchParams.get('date'), 'all');
    assert.equal(url.searchParams.get('status'), 'active');
    assert.equal(adminShopPath('a/b').includes('a%2Fb'), true);
});

test('admin dates use Assam time at UTC day boundaries', () => {
    assert.equal(adminToday(new Date('2026-12-01T20:00:00Z')), '2026-12-02');
    assert.equal(adminToday(new Date('2026-12-01T17:00:00Z')), '2026-12-01');
});

test('malformed bookmarked page numbers fall back to the first page', () => {
    for (const value of [null, '', 'NaN', 'Infinity', '-1', '0', '1.5'])
        assert.equal(adminPageNumber(value), 1);
    assert.equal(adminPageNumber('3'), 3);
});

test('catalogue changes refresh approval counts, imports and storefront data once', async () => {
    const keys = [];
    await invalidateAdminWorkspace(
        {
            invalidateQueries: ({ queryKey }) => {
                keys.push(queryKey[0]);
                return Promise.resolve();
            },
        },
        ['catalog', 'godown', 'catalog'],
    );
    for (const key of [
        'admin-overview',
        'pending-products',
        'master-products',
        'godown-items-multi',
        'featured-products',
        'admin-catalog-audit',
    ])
        assert.ok(keys.includes(key));
    assert.equal(keys.length, new Set(keys).size);
});

test('admin payloads cannot enter the persisted public cache', () => {
    for (const key of [
        'admin-overview',
        'admin-shop',
        'admin-shops',
        'admin-live-orders',
        'admin-vendor-requests',
        'pending-products',
    ]) {
        assert.equal(
            shouldPersistQuery({
                queryKey: [key],
                state: { status: 'success' },
            }),
            false,
        );
    }
});

test('admin requests include cookies and preserve access errors', async (t) => {
    const mocked = t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(options.credentials, 'include');
        return {
            ok: false,
            status: 403,
            json: async () => ({ message: 'Forbidden' }),
        };
    });
    await assert.rejects(
        fetchAdminJSON('/api/admin/overview'),
        (error) => error.status === 403 && error.message === 'Forbidden',
    );
    mocked.mock.restore();
});

test('vendor reminders target the vendor and include only the order reference and dashboard link', () => {
    const order = {
        _id: '123456789012345678abcdef', status: 'pending', vendorPhone: '+91 90000-00002',
        customerId: { phone: '9000000003' }, deliveryOtp: '1234', instructions: 'Private note',
    };
    const contact = vendorOrderContact(order);
    assert.equal(contact.call, 'tel:+919000000002');
    const url = new URL(contact.whatsapp);
    assert.equal(url.origin + url.pathname, 'https://wa.me/919000000002');
    const text = url.searchParams.get('text');
    assert.ok(text.includes('#ABCDEF'));
    assert.ok(text.includes('https://www.munahut.in/vendor/orders?q=' + order._id));
    assert.doesNotMatch(text, /9000000003|Private note|OTP/);
    for (const vendorPhone of [null, '', '123', '9000000002?text=oops']) {
        assert.equal(vendorOrderContact({ ...order, vendorPhone }), null);
    }
    for (const status of ['delivered', 'cancelled']) {
        assert.equal(vendorOrderContact({ ...order, status }).whatsapp, undefined);
    }
});
