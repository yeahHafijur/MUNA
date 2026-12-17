import test from 'node:test';
import assert from 'node:assert/strict';
import {
    accountSections,
    accountReturnPath,
    mergeAccountPatch,
    mergeSessionSnapshot,
    accountIdentity,
    readLocationSnapshot,
    profileError,
    addressCoordinates,
    newLocationId,
    fetchAccountJSON,
    accountGPS,
} from '../src/utils/accountWorkspace.js';
import { shouldPersistQuery } from '../src/utils/queryClient.js';

test('account routes have distinct destinations and sign-in returns only to allowed internal pages', () => {
    assert.deepEqual(
        accountSections.map((item) => item.path),
        [
            '/profile',
            '/profile/details',
            '/profile/addresses',
            '/profile/settings',
        ],
    );
    assert.equal(accountReturnPath('/profile/addresses'), '/profile/addresses');
    for (const path of [
        '//evil.invalid',
        '/profile/../admin',
        '/profile%2fadmin',
        'https://evil.invalid',
        '/admin',
        '/profile//details',
    ])
        assert.equal(accountReturnPath(path), '/');
});
test('partial profile updates preserve newer address data and ignore other accounts', () => {
    const current = {
        _id: 'a',
        name: 'Old',
        savedLocations: [{ _id: 'new' }],
        locationsVersion: 4,
    };
    assert.equal(
        mergeAccountPatch(current, { _id: 'b', name: 'Other' }),
        current,
    );
    const updated = mergeAccountPatch(current, {
        _id: 'a',
        name: 'New',
        savedLocations: [],
        locationsVersion: 2,
    });
    assert.equal(updated.name, 'New');
    assert.equal(updated.savedLocations, current.savedLocations);
    assert.equal(updated.locationsVersion, 4);
    assert.equal(mergeAccountPatch(null, { _id: 'a' }), null);
});
test('remembered identity excludes addresses, phone and authentication tokens', () => {
    const stored = accountIdentity({
        _id: 'a',
        role: 'customer',
        phone: 'private',
        savedLocations: [{}],
        token: 'private',
        fcmTokens: ['private'],
    });
    for (const key of ['phone', 'savedLocations', 'token', 'fcmTokens'])
        assert.equal(stored[key], undefined);
});
test('late session reads retain local edits while refreshing authoritative role and email', () => {
    const result = mergeSessionSnapshot(
        {
            _id: 'a',
            name: 'Old',
            phone: 'Old',
            email: 'server',
            role: 'customer',
            savedLocations: [],
            locationsVersion: 1,
        },
        {
            _id: 'a',
            name: 'New',
            phone: 'Old',
            email: 'cached',
            role: 'vendor',
            savedLocations: [{ _id: 'new' }],
            locationsVersion: 2,
        },
        { name: 2 },
        1,
    );
    assert.equal(result.name, 'New');
    assert.equal(result.role, 'customer');
    assert.equal(result.email, 'server');
    assert.equal(result.savedLocations[0]._id, 'new');
});
test('location snapshots support legacy arrays but reject malformed server data', () => {
    assert.deepEqual(readLocationSnapshot([]), {
        savedLocations: [],
        locationsVersion: 0,
    });
    assert.throws(() => readLocationSnapshot({}));
    assert.throws(() =>
        readLocationSnapshot({ savedLocations: [], locationsVersion: -1 }),
    );
    assert.equal(
        shouldPersistQuery({
            queryKey: ['account-locations', 'a'],
            state: { status: 'success' },
        }),
        false,
    );
});
test('coordinates accept zero without treating absent, boolean or out-of-range values as a pin', () => {
    assert.deepEqual(addressCoordinates(0, '0'), { lat: 0, lng: 0 });
    for (const [lat, lng] of [
        ['', 0],
        [91, 0],
        [0, 181],
        [false, 0],
        ['NaN', 2],
    ])
        assert.equal(addressCoordinates(lat, lng), null);
    assert.match(newLocationId(), /^[a-f0-9]{24}$/);
});
test('profile validation permits name-only changes when no phone is present', () => {
    assert.equal(profileError('A name', ''), '');
    assert.ok(profileError(' ', ''));
    assert.ok(profileError('Name', '12'));
});
test('account writes send cookies and preserve server conflict messages', async (t) => {
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(options.credentials, 'include');
        return {
            ok: false,
            status: 409,
            json: async () => ({ message: 'Active orders must be completed' }),
        };
    });
    await assert.rejects(
        fetchAccountJSON('/api/user/account', { method: 'DELETE' }),
        (error) =>
            error.status === 409 && error.message.includes('Active orders'),
    );
});
test('a cancelled GPS request cannot resolve a stale address pin', async (t) => {
    let complete;
    Object.defineProperty(globalThis.navigator, 'geolocation', {
        configurable: true,
        value: {
            getCurrentPosition: (success) => {
                complete = success;
            },
        },
    });
    t.after(() => {
        delete globalThis.navigator.geolocation;
    });
    const controller = new AbortController();
    const pending = accountGPS(controller.signal);
    controller.abort();
    await assert.rejects(pending, (error) => error.name === 'AbortError');
    complete({ coords: { latitude: 1, longitude: 2 } });
});
