import { repeatItems, repeatQuote } from '../utils/repeatOrder';
import { useState } from 'react';
import { usePreferences } from '../hooks/usePreferences';
import { useCart } from '../context/CartContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { fetchAccountJSON } from '../utils/accountWorkspace';

export default function BuyAgain({ order }) {
    const { t } = usePreferences();
    const { replaceCart, cartItems } = useCart();
    const [busy, setBusy] = useState(false);
    const navigate = useNavigate();
    async function review() {
        if (busy) return;
        setBusy(true);
        try {
            const shopId = typeof order.shopId === 'string' ? order.shopId : order.shopId._id;
            const items = repeatItems(order.items);
            if (!items.length) throw new Error(t('No items available'));
            const data = await fetchAccountJSON('/api/orders/preview', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ shopId, items }),
            });
            if (!data.shop.isOpen) throw new Error(t('Shop closed'));
            const { available, total } = repeatQuote(data.items);
            if (!available.length) throw new Error(t('No items available'));
            const message = [
                data.shop.name,
                ...available.map((item) => item.quantity + ' × ' + item.name + ' · ₹' + item.price),
                t('Items subtotal') + ' ₹' + (total / 100).toFixed(2),
                order.items.length > available.length && t('Unavailable items skipped') + ': ' + (order.items.length - available.length),
                cartItems.length > 0 && t('Replace your current cart?'),
            ].filter(Boolean).join('\n');
            const proceed = () => {
                replaceCart(shopId, available);
                navigate('/cart');
            };
            if (window.confirm(message)) proceed();
        } catch (error) {
            toast.error(error.message);
        } finally { setBusy(false); }
    }
    return <button type="button" disabled={busy} onClick={review}
        className="mt-3 w-full bg-amber-400 rounded-xl p-3 font-bold text-amber-950">
        {busy ? '…' : t('Buy Again')}
    </button>;
}
