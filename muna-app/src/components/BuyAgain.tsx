import { useState } from 'react';
import { usePreferences } from '../hooks/usePreferences';
import { useCart } from '../context/CartContext';
import { Alert, TouchableOpacity, Text } from 'react-native';
import { useRouter } from 'expo-router';
import api from '@/api/api';

type Item = { productId: string; quantity: number; price: number; name: string; available: boolean };
type Order = { shopId: string | { _id: string }; items: { productId: string | { _id: string } | null; quantity: number }[] };

export default function BuyAgain({ order }: { order: Order }) {
    const { t } = usePreferences();
    const { replaceCart, cartItems, isCartLoading } = useCart();
    const [busy, setBusy] = useState(false);
    const router = useRouter();
    async function review() {
        if (busy || isCartLoading) return;
        setBusy(true);
        try {
            const shopId = typeof order.shopId === 'string' ? order.shopId : order.shopId._id;
            const items = order.items.flatMap(({ productId, quantity }) => {
                const id = typeof productId === 'string' ? productId : productId?._id;
                return id ? [{ productId: id, quantity }] : [];
            });
            if (!items.length) throw new Error(t('No items available'));
            const { data } = await api.post('/api/orders/preview', { shopId, items });
            if (!data.shop.isOpen) throw new Error(t('Shop closed'));
            const available = data.items.filter((item: Item) => item.available);
            if (!available.length) throw new Error(t('No items available'));
            const total = available.reduce((sum: number, item: Item) => sum + Math.round(item.price * 100) * item.quantity, 0);
            const message = [
                data.shop.name,
                ...available.map((item: Item) => item.quantity + ' × ' + item.name + ' · ₹' + item.price),
                t('Items subtotal') + ' ₹' + (total / 100).toFixed(2),
                order.items.length > available.length && t('Unavailable items skipped') + ': ' + (order.items.length - available.length),
                cartItems.length > 0 && t('Replace your current cart?'),
            ].filter(Boolean).join('\n');
            const proceed = () => {
                replaceCart(shopId, available);
                router.push('/cart');
            };
            Alert.alert(t('Buy Again'), message, [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Review cart'), onPress: proceed },
            ]);
        } catch (error: any) {
            Alert.alert(t('Buy Again'), error.response?.data?.message || error.message);
        } finally { setBusy(false); }
    }
    return <TouchableOpacity disabled={busy || isCartLoading} onPress={event => { event.stopPropagation(); void review(); }}
        className="mt-3 bg-amber-400 rounded-xl p-3">
        <Text className="text-center font-bold text-amber-950">{busy ? '…' : t('Buy Again')}</Text>
    </TouchableOpacity>;
}
