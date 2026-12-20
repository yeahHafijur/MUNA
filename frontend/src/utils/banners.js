// Public feed order is sortOrder ascending, newest first for ties.
export function bannerUrl(value) {
    if (typeof value !== 'string') return '';
    const url = value.trim();
    if (!url || url.includes('\\') || Array.from(url).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return '';
    if (url.startsWith('/') && !url.startsWith('//')) return url;
    if (!/^https?:\/\/[^/]/i.test(url)) return '';
    try {
        const parsed = new URL(url);
        return parsed.hostname && !parsed.username && !parsed.password ? url : '';
    } catch { return ''; }
}

export function topBanners(data) {
    if (!Array.isArray(data)) return [];
    return data.flatMap((item) => {
        if (!item || item.position !== 'top' || item.isActive !== true) return [];
        const image = bannerUrl(item.image);
        if (!image) return [];
        return [{
            id: item._id || image, image, link: bannerUrl(item.link),
            order: Number(item.sortOrder) || 0, created: Date.parse(item.createdAt || '') || 0,
        }];
    }).sort((a, b) => a.order - b.order || b.created - a.created);
}
