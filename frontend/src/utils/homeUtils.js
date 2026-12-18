/* ─── Category Style Mapper ─── */
export const getCategoryIcon = (cat) => {
    const l = cat.toLowerCase();
    if (l.includes('grocery') || l.includes('kirana'))
        return { emoji: '🥬', bg: 'bg-green-50' };
    if (l.includes('fruit') || l.includes('veg'))
        return { emoji: '🍎', bg: 'bg-red-50' };
    if (l.includes('dairy') || l.includes('milk'))
        return { emoji: '🥛', bg: 'bg-blue-50' };
    if (l.includes('meat') || l.includes('egg'))
        return { emoji: '🥩', bg: 'bg-orange-50' };
    if (l.includes('personal') || l.includes('pharm'))
        return { emoji: '🧴', bg: 'bg-teal-50' };
    if (l.includes('all')) return { emoji: '🏪', bg: 'bg-gray-100' };
    return { emoji: '🛍️', bg: 'bg-purple-50' };
};

/* ─── Haversine ─── */
export const haversine = (lat1, lon1, lat2, lon2) => {
    if (
        ![lat1, lon1, lat2, lon2].every(
            (value) => typeof value === 'number' && Number.isFinite(value),
        ) ||
        Math.abs(lat1) > 90 ||
        Math.abs(lat2) > 90 ||
        Math.abs(lon1) > 180 ||
        Math.abs(lon2) > 180
    )
        return Infinity;
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const storeCategory = (category) => {
    const name =
        typeof category === 'string'
            ? category.trim().replace(/\s+/g, ' ')
            : '';
    const aliases = {
        restaurant: 'Restaurant',
        resturent: 'Restaurant',
        resturant: 'Restaurant',
        grocery: 'Grocery',
        groceries: 'Grocery',
    };
    return aliases[name.toLowerCase()] || name || 'Grocery';
};

// Product categories use the merchant image first and a label-specific icon otherwise.
const shopIcons = [
    [/atta|rice|daal|dal\b|grain|flour/, '🌾'],
    [/bakery|biscuit|bread|cookie/, '🍪'],
    [/clean|detergent|laundry/, '🧹'],
    [/cold drink|juice|beverage|soda/, '🧃'],
    [/colgate|tooth|brush|oral care/, '🪥'],
    [/dairy|milk|curd|paneer/, '🥛'],
    [/dry fruit|dried fruit|nuts|almond/, '🥜'],
    [/masala|spice|oil/, '🌶️'],
    [/maxo|killer|candle|mosquito/, '🕯️'],
    [/personal|skin|shampoo|beauty/, '🧴'],
    [/station[ae]ry|school|notebook/, '✏️'],
    [/vegetable/, '🥦'],
    [/snack|chips|namkeen/, '🍿'],
    [/chocolate|sweet/, '🍫'],
    [/tea|coffee/, '☕'],
    [/baby/, '🍼'],
    [/fish/, '🐟'],
    [/egg/, '🥚'],
];

export function shopCategoryIcon(name) {
    const label = name.toLowerCase();
    return shopIcons.find(([pattern]) => pattern.test(label))?.[1] ?? getCategoryIcon(name).emoji;
}
