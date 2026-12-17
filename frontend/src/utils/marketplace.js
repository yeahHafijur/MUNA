export const marketPages = [
    { path: '/daily-market', label: 'Nearby' },
    { path: '/daily-market/mine', label: 'My listings' },
];
export async function fetchMarketJSON(url, options = {}) {
    const response = await fetch(url, { ...options, credentials: 'include' });
    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error('Could not read the server response. Please retry.');
    }
    if (!response.ok)
        throw Object.assign(
            new Error(data.message || 'Marketplace request failed'),
            { status: response.status },
        );
    return data;
}
export const itemOwnerId = (item) =>
    typeof item?.userId === 'object' ? item.userId?._id : item?.userId;
export const listingState = (item, now = Date.now()) =>
    !item ||
    !Number.isFinite(new Date(item.expiresAt).getTime()) ||
    new Date(item.expiresAt).getTime() <= now
        ? 'expired'
        : item.status === 'active'
          ? 'active'
          : 'soldout';
export function timeLeft(expiresAt, now = Date.now()) {
    const minutes = Math.ceil((new Date(expiresAt).getTime() - now) / 60000);
    if (!Number.isFinite(minutes) || minutes <= 0) return 'Expired';
    return minutes >= 60
        ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm left'
        : minutes + 'm left';
}
export const marketMoney = (amount) =>
    new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
export const marketPage = (value) =>
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0 &&
    Number(value) <= 100000
        ? Number(value)
        : 1;
export function marketParams(params, changes) {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [key, value] of Object.entries(changes)) {
        if (value == null || value === '' || value === 'all') next.delete(key);
        else next.set(key, String(value));
    }
    return next;
}
export function mergeMessages(pages) {
    const seen = new Set();
    return [...(pages || [])]
        .reverse()
        .flatMap((page) => page.messages || [])
        .filter((message) => {
            if (seen.has(message._id)) return false;
            seen.add(message._id);
            return true;
        });
}
export function appendMessage(data, message) {
    if (
        !data?.pages?.length ||
        data.pages.some((page) =>
            page.messages.some((row) => row._id === message._id),
        )
    )
        return data;
    return {
        ...data,
        pages: data.pages.map((page, index) =>
            index ? page : { ...page, messages: [...page.messages, message] },
        ),
    };
}
export const otherParticipant = (session, userId) =>
    session?.buyerId?._id === userId ? session?.sellerId : session?.buyerId;
export function invalidateMarket(client) {
    return Promise.all(
        [
            'market-nearby',
            'market-owned',
            'market-detail',
            'market-chats',
            'unreadChatCount',
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
}
