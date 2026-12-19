import { usePreferences } from '../../hooks/usePreferences';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Minus, Plus, Trash2, ShoppingBag } from 'lucide-react-native';

interface CartItemsProps {
    busy: boolean;
    cartItems: { productId: string; name: string; price: number; quantity: number }[];
    updateQuantity: (id: string, qty: number) => void;
    removeFromCart: (id: string) => void;
}

const CartItems: React.FC<CartItemsProps> = ({ busy, cartItems, updateQuantity, removeFromCart }) => {
    const { t } = usePreferences();
    return (
        <View className="bg-white rounded-2xl p-4 border border-slate-200 mb-4">
            <View className="flex-row gap-2 items-center mb-4">
                <View className="bg-amber-50 rounded-xl p-2"><ShoppingBag size={17} color="#a35a00" /></View>
                <Text className="text-base font-bold text-slate-900">{t('Your items')} ({cartItems.reduce((sum, item) => sum + item.quantity, 0)})</Text>
            </View>
            
            <View className="gap-5">
                {cartItems.map((item, index) => (
                    <View key={item.productId} className={`flex-row items-center gap-3 ${index !== cartItems.length - 1 ? 'border-b border-slate-50 pb-5' : ''}`}>
                        <View className="flex-1 pr-2">
                            <Text className="text-[14px] font-bold text-slate-800 leading-tight mb-1" numberOfLines={2}>
                                {item.name}
                            </Text>
                            <Text className="text-[14px] font-black text-slate-900">₹{Number((item.price * item.quantity).toFixed(2))}</Text>
                            {item.quantity > 1 && <Text className="text-xs text-slate-500">₹{item.price} each</Text>}
                        </View>

                        <View className="flex-row items-center bg-emerald-50 rounded-xl border border-emerald-100/50 p-1 shadow-sm h-10">
                            {item.quantity === 1 ? (
                                <TouchableOpacity disabled={busy} accessibilityLabel={"Remove " + item.name}
                                    onPress={() => removeFromCart(item.productId)}
                                    className="w-8 h-full items-center justify-center bg-white rounded-lg shadow-sm"
                                >
                                    <Trash2 size={14} color="#ef4444" />
                                </TouchableOpacity>
                            ) : (
                                <TouchableOpacity disabled={busy} accessibilityLabel={"Decrease " + item.name}
                                    onPress={() => updateQuantity(item.productId, item.quantity - 1)}
                                    className="w-8 h-full items-center justify-center bg-white rounded-lg shadow-sm"
                                >
                                    <Minus size={14} color="#059669" />
                                </TouchableOpacity>
                            )}
                            
                            <Text className="w-8 text-center text-[14px] font-black text-emerald-800">
                                {item.quantity}
                            </Text>
                            
                            <TouchableOpacity disabled={busy} accessibilityLabel={"Increase " + item.name}
                                onPress={() => updateQuantity(item.productId, item.quantity + 1)}
                                className="w-8 h-full items-center justify-center bg-emerald-600 rounded-lg shadow-sm"
                            >
                                <Plus size={14} color="#fff" />
                            </TouchableOpacity>
                        </View>
                    </View>
                ))}
            </View>
        </View>
    );
};

export default CartItems;
