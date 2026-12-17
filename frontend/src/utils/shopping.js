export const money = (value) =>
    new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
    }).format(Number(value) || 0);
export const categoryLabel = (value) =>
    typeof value === 'string'
        ? /^[a-f\d]{24}$/i.test(value)
            ? ''
            : value
        : typeof value?.name === 'string'
          ? value.name
          : '';
export function searchParams(current, changes) {
    const next = new URLSearchParams(current);
    next.delete('page');
    next.delete('shopPage');
    for (const [key, value] of Object.entries(changes)) {
        if (value == null || value === '' || value === false || value === 'all')
            next.delete(key);
        else next.set(key, String(value));
    }
    return next;
}
export const searchPage = (value) =>
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0 &&
    Number(value) <= 10000
        ? Number(value)
        : 1;
