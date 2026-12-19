import { usePreferences } from '../../hooks/usePreferences';
import React from 'react';
import { View, Text } from 'react-native';
import { Receipt } from 'lucide-react-native';

interface CartSummaryProps {
    cartTotal: number;
    pendingLabel: string;
    deliveryFee: number | null;
}

const CartSummary: React.FC<CartSummaryProps> = ({ pendingLabel, cartTotal, deliveryFee }) => {
    const finalTotal = deliveryFee === null ? null : Number((cartTotal + deliveryFee).toFixed(2));

    const { t } = usePreferences();
    return (
        <View className="bg-white rounded-2xl p-4 border border-slate-200 mb-4">
            <View className="flex-row items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                <View className="bg-amber-50 rounded-xl p-2"><Receipt size={17} color="#a35a00" /></View>
                <Text className="text-[16px] font-black text-slate-900">{t('Order summary')}</Text>
            </View>

            <View className="gap-3">
                <View className="flex-row justify-between items-center">
                    <Text className="text-[13px] font-semibold text-slate-500">{t('Items subtotal')}</Text>
                    <Text className="text-[14px] font-bold text-slate-800">₹{Number(cartTotal.toFixed(2))}</Text>
                </View>

                <View className="flex-row justify-between items-center">
                    <Text className="text-[13px] font-semibold text-slate-500">{t('Delivery')}</Text>
                    {deliveryFee !== null ? (
                        <Text className="text-[14px] font-bold text-emerald-600">{deliveryFee === 0 ? t('Free') : '₹' + deliveryFee}</Text>
                    ) : (
                        <Text className="text-[12px] font-bold text-slate-600">{pendingLabel}</Text>
                    )}
                </View>

                <View className="flex-row justify-between items-center mt-2">
                    <Text className="text-[13px] font-semibold text-slate-500">{t('Payment')}</Text>
                    <View className="bg-amber-50 px-2 py-1 rounded-md border border-amber-100">
                        <Text className="text-[11px] font-black text-amber-700">{t('Cash on delivery')}</Text>
                    </View>
                </View>

                <View className="flex-row justify-between items-center pt-3 border-t border-slate-100 border-dashed">
                    <Text className="text-[16px] font-black text-slate-900">{t('To pay')}</Text>
                    <Text className="text-[18px] font-black text-slate-900">{finalTotal === null ? '—' : '₹' + finalTotal}</Text>
                </View>
            </View>
        </View>
    );
};

export default CartSummary;
