// Order history may contain populated references or nulls after catalogue removal.
export function repeatItems(rows) {
    return rows.flatMap(({ productId, quantity }) => {
        const id = typeof productId === 'string' ? productId : productId?._id;
        return id ? [{ productId: id, quantity }] : [];
    });
}

export function repeatQuote(rows) {
    const available = rows.filter(item => item.available);
    const total = available.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
    return { available, total };
}
