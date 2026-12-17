export const CART_KEY = 'muna-cart-v2';
export const emptyCart = () => ({ shopId: null, items: [] });
export const shopIdOf = (value) => {
    const id = typeof value === 'object' && value ? value._id : value;
    return typeof id === 'string' && /^[a-f\d]{24}$/i.test(id)
        ? id.toLowerCase()
        : null;
};
export function normalizeCart(value) {
    const shopId = shopIdOf(value?.shopId);
    if (!shopId || !Array.isArray(value?.items)) return emptyCart();
    const rows = new Map();
    for (const row of value.items.slice(0, 100)) {
        const id = shopIdOf(row?.productId),
            price = Number(row?.price),
            quantity = Number(row?.quantity);
        if (
            !id ||
            !['number', 'string'].includes(typeof row?.price) ||
            !['number', 'string'].includes(typeof row?.quantity) ||
            String(row.price).trim() === '' ||
            !Number.isFinite(price) ||
            price < 0 ||
            !Number.isSafeInteger(Math.round(price * 100)) ||
            !Number.isInteger(quantity) ||
            quantity < 1
        )
            continue;
        if (!rows.has(id) && rows.size >= 50) continue;
        rows.set(id, {
            productId: id,
            name:
                typeof row.name === 'string' ? row.name.slice(0, 200) : 'Item',
            price: Math.round(price * 100) / 100,
            quantity: Math.min(50, (rows.get(id)?.quantity || 0) + quantity),
            image: typeof row.image === 'string' ? row.image : '',
        });
    }
    return rows.size ? { shopId, items: [...rows.values()] } : emptyCart();
}
export function readCart(storage) {
    try {
        const current = storage.getItem(CART_KEY);
        if (current) return normalizeCart(JSON.parse(current));
        return normalizeCart({
            shopId: storage.getItem('cartShopId'),
            items: JSON.parse(storage.getItem('cartItems') || '[]'),
        });
    } catch {
        return emptyCart();
    }
}
export const cartTotal = (items) =>
    items.reduce(
        (total, item) => total + Math.round(item.price * 100) * item.quantity,
        0,
    ) / 100;
export const cartSignature = (cart) =>
    JSON.stringify({
        shopId: cart.shopId,
        items: cart.items.map((row) => [
            row.productId,
            row.quantity,
            row.price,
        ]),
    });
export function addCartItem(cart, product, rawShopId, replace = false) {
    const shopId = shopIdOf(rawShopId) || shopIdOf(product?.shopId),
        productId = shopIdOf(product?._id);
    const price = Number(product?.price);
    if (
        !shopId ||
        !productId ||
        !['number', 'string'].includes(typeof product?.price) ||
        String(product.price).trim() === '' ||
        (product?.shopId && shopIdOf(product.shopId) !== shopId) ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isSafeInteger(Math.round(price * 100))
    )
        return {
            error: 'INVALID_PRODUCT',
            message: 'Please refresh this product before adding it',
        };
    if (product.inStock === false || product.shopIsOpen === false)
        return {
            error: 'UNAVAILABLE',
            message: 'This item is not available to order',
        };
    if (!replace && cart.shopId && cart.shopId !== shopId)
        return { error: 'DIFFERENT_SHOP_ERROR' };
    const items = replace ? [] : cart.items,
        existing = items.find((row) => row.productId === productId);
    if (existing?.quantity >= 50 || (!existing && items.length >= 50))
        return {
            error: 'LIMIT',
            message:
                'A cart can contain up to 50 products and 50 units per product',
        };
    const item = {
        productId,
        name: product.name,
        price,
        image: product.image,
        quantity: 1,
    };
    return {
        cart: normalizeCart({
            shopId,
            items: existing
                ? items.map((row) =>
                      row.productId === productId
                          ? { ...row, quantity: row.quantity + 1 }
                          : row,
                  )
                : [...items, item],
        }),
    };
}
