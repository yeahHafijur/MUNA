export const accountSections = [
    { path: '/profile', label: 'Account' },
    { path: '/profile/details', label: 'Details' },
    { path: '/profile/addresses', label: 'Addresses' },
    { path: '/profile/settings', label: 'Settings' },
];

export function accountIdentity(user) {
    if (!user?._id) return null;
    return Object.fromEntries(
        ['_id', 'name', 'email', 'role', 'profilePic'].map((key) => [
            key,
            user[key],
        ]),
    );
}

export function mergeSessionSnapshot(
    snapshot,
    current,
    revisions,
    startedRevision,
) {
    if (!current || snapshot._id !== current._id) return snapshot;
    const next = { ...snapshot };
    for (const key of ['name', 'phone'])
        if ((revisions[key] || 0) > startedRevision) next[key] = current[key];
    if ((current.locationsVersion || 0) > (snapshot.locationsVersion || 0)) {
        next.savedLocations = current.savedLocations;
        next.locationsVersion = current.locationsVersion;
    }
    return next;
}

export async function fetchAccountJSON(url, options = {}) {
    const response = await fetch(url, { ...options, credentials: 'include' });
    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error('Invalid server response. Please retry.');
    }
    if (!response.ok)
        throw Object.assign(
            new Error(data.message || 'Could not complete this request'),
            { status: response.status },
        );
    return data;
}

export function mergeAccountPatch(current, patch) {
    if (!current || !patch || current._id !== patch._id) return current;
    const changes = { ...patch };
    if (
        'savedLocations' in changes &&
        (!Array.isArray(changes.savedLocations) ||
            !Number.isSafeInteger(changes.locationsVersion) ||
            changes.locationsVersion < (current.locationsVersion || 0))
    ) {
        delete changes.savedLocations;
        delete changes.locationsVersion;
    }
    return Object.entries(changes).every(
        ([key, value]) => current[key] === value,
    )
        ? current
        : { ...current, ...changes };
}

export function readLocationSnapshot(data) {
    const snapshot = Array.isArray(data)
        ? { savedLocations: data, locationsVersion: 0 }
        : data;
    if (
        !snapshot ||
        !Array.isArray(snapshot.savedLocations) ||
        !Number.isSafeInteger(snapshot.locationsVersion) ||
        snapshot.locationsVersion < 0
    )
        throw new Error('Could not read saved addresses. Please retry.');
    return {
        savedLocations: snapshot.savedLocations,
        locationsVersion: snapshot.locationsVersion,
    };
}

export function accountReturnPath(path) {
    if (path === '/cart' || path === '/search') return path;
    if (typeof path === 'string' && (/^\/daily-market(?:\/(?:post|mine)|\/item\/[a-f0-9]{24})?$/.test(path) || /^\/chat(?:\/[a-f0-9]{24})?$/.test(path))) return path;
    return typeof path === 'string' &&
        /^\/profile(?:\/(?:details|addresses|settings|orders|wishlist))?$/.test(
            path,
        )
        ? path
        : '/';
}

export function profileError(name, phone) {
    if (!name.trim() || name.length > 120)
        return 'Enter your name, up to 120 characters';
    if (phone.trim() && !/^\d{10}$/.test(phone.trim()))
        return 'Enter a valid 10-digit phone number';
    return '';
}

export function addressCoordinates(lat, lng) {
    if (
        [lat, lng].some(
            (value) =>
                value === '' ||
                value == null ||
                !['number', 'string'].includes(typeof value) ||
                !String(value).trim(),
        )
    )
        return null;
    const latitude = Number(lat),
        longitude = Number(lng);
    return Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        Math.abs(latitude) <= 90 &&
        Math.abs(longitude) <= 180
        ? { lat: latitude, lng: longitude }
        : null;
}

export function newLocationId() {
    return [...crypto.getRandomValues(new Uint8Array(12))]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

export function accountGPS(signal) {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Location is unavailable in this browser'));
            return;
        }
        const abort = () =>
            reject(
                new DOMException('Location request cancelled', 'AbortError'),
            );
        if (signal?.aborted) {
            abort();
            return;
        }
        signal?.addEventListener('abort', abort, { once: true });
        navigator.geolocation.getCurrentPosition(
            (position) => {
                signal?.removeEventListener('abort', abort);
                if (!signal?.aborted)
                    resolve({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                    });
            },
            (error) => {
                signal?.removeEventListener('abort', abort);
                if (!signal?.aborted)
                    reject(
                        new Error(
                            error.code === 1
                                ? 'Location permission was denied'
                                : 'Could not get a location. Please retry.',
                        ),
                    );
            },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
        );
    });
}
