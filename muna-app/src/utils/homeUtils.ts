/* ─── Category Style Mapper ─── */
export const getCategoryIcon = (cat: string) => {
    const l = String(cat || '').toLowerCase();
    if (l.includes('grocery') || l.includes('kirana')) return { emoji: '🥬', bg: '#f0fdf4' }; // bg-green-50
    if (l.includes('fruit') || l.includes('veg')) return { emoji: '🍎', bg: '#fef2f2' }; // bg-red-50
    if (l.includes('dairy') || l.includes('milk')) return { emoji: '🥛', bg: '#eff6ff' }; // bg-blue-50
    if (l.includes('meat') || l.includes('egg')) return { emoji: '🥩', bg: '#fff7ed' }; // bg-orange-50
    if (l.includes('personal') || l.includes('pharm')) return { emoji: '🧴', bg: '#f0fdfa' }; // bg-teal-50
    if (l.includes('all')) return { emoji: '🏪', bg: '#f1f5f9' }; // bg-slate-100
    return { emoji: '🛍️', bg: '#faf5ff' }; // bg-purple-50
};

/* ─── Haversine ─── */
export const haversine = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return Infinity;
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Product categories use the merchant image first and a label-specific icon otherwise.
const shopIcons: [RegExp, string][] = [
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

export function shopCategoryIcon(name: string) {
    const label = name.toLowerCase();
    return shopIcons.find(([pattern]) => pattern.test(label))?.[1] ?? getCategoryIcon(name).emoji;
}
