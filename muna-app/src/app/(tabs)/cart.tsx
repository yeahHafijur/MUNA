import { usePreferences } from '../../hooks/usePreferences';
import React, { useState, useRef } from 'react';
import { BackHandler, View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert, TextInput, Modal } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ArrowLeft, ShoppingBag, MessageSquare, Users, ChevronDown } from 'lucide-react-native';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import api from '@/api/api';

import CartItems from '@/components/cart/CartItems';
import CartLocation from '@/components/cart/CartLocation';
import { useDestination } from '@/hooks/useDestination';
import { useQuery } from '@tanstack/react-query';
import CartSummary from '@/components/cart/CartSummary';

export default function CartScreen() {
    const { user } = useAuth();
    const { cartShopId } = useCart();
    return <Checkout key={(user?._id || 'guest') + ':' + cartShopId} />;
}

function Checkout() {
    const { t } = usePreferences();
    const router = useRouter();
    const { cartItems, cartShopId, getTotal, clearCart, updateQuantity, removeFromCart } = useCart();
    const { user, token, login } = useAuth();

    const { destination: gpsLocation, ready } = useDestination();
    const [delivery, setDelivery] = useState(false);
    const [noteOpen, setNoteOpen] = useState(false);
    const [picker, setPicker] = useState(false);
    const [other, setOther] = useState(false);
    const [recipientName, setRecipientName] = useState('');
    const [recipientPhone, setRecipientPhone] = useState('');
    const [instructions, setInstructions] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPhoneModal, setShowPhoneModal] = useState(false);
    const [phoneNumber, setPhoneNumber] = useState('');
    const [savingPhone, setSavingPhone] = useState(false);
    const submitting = useRef(false);
    const orderRequest = useRef<{ fingerprint: string; key: string } | null>(null);
    const currentUser = useRef(user);
    currentUser.current = user;

    useFocusEffect(React.useCallback(() => {
        if (!delivery) return;
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            if (!submitting.current) setDelivery(false);
            return true;
        });
        return () => subscription.remove();
    }, [delivery]));

    const quote = useQuery({
        queryKey: ['delivery-quote', cartShopId, gpsLocation?.lat, gpsLocation?.lng],
        enabled: delivery && ready && !!gpsLocation && !!cartShopId && cartItems.length > 0 && !loading,
        queryFn: async ({ signal }) => (await api.post('/api/shops/' + cartShopId + '/calculate-delivery',
            { lat: gpsLocation?.lat, lng: gpsLocation?.lng }, { signal })).data,
        staleTime: 0, retry: false, refetchInterval: 60000,
    });
    const deliveryFee = quote.isError || quote.isFetching ? null : quote.data?.deliveryFee ?? null;
    const locationReady = ready && gpsLocation && deliveryFee !== null;

    const handleCheckout = async () => {
        if (!delivery || submitting.current) return;
        if (!currentUser.current) {
            Alert.alert('Login Required', 'Please login to place an order.', [
                { text: 'Login', onPress: () => router.push('/login') },
                { text: 'Cancel', style: 'cancel' }
            ]);
            return;
        }
        if (!locationReady || !gpsLocation) {
            Alert.alert('Location Required', 'Please provide your location to calculate delivery fee.');
            return;
        }

        if (other && (!recipientName.trim() || !/^[6-9]\d{9}$/.test(recipientPhone))) {
            Alert.alert('Recipient details', 'Enter a name and a valid 10-digit mobile number.');
            return;
        }

        // Check for phone number for first-time buyers
        if (!currentUser.current.phone) {
            setShowPhoneModal(true);
            return;
        }

        submitting.current = true;
        setLoading(true);
        try {
            const finalTotal = getTotal() + (deliveryFee || 0);

            const orderData = {
                shopId: cartShopId,
                items: cartItems.map(item => ({
                    productId: item.productId,
                    quantity: item.quantity,
                    price: item.price,
                })),
                totalAmount: finalTotal,
                deliveryFee,
                deliveryLocation: {
                    address: gpsLocation.address || gpsLocation.label || 'GPS Location',
                    lat: gpsLocation.lat,
                    lng: gpsLocation.lng
                },
                customerLocationLat: gpsLocation.lat,
                customerLocationLng: gpsLocation.lng,
                distance: quote.data.distance,
                expectedTotal: finalTotal,
                ...(other ? { recipient: { name: recipientName.trim(), phone: recipientPhone } } : {}),
                instructions: instructions.trim(),
                paymentMethod: 'cash'
            };

            const fingerprint = JSON.stringify(orderData);
            if (orderRequest.current?.fingerprint !== fingerprint) orderRequest.current = {
                fingerprint, key: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
            };
            await api.post('/api/orders', orderData, { headers: { 'Idempotency-Key': orderRequest.current.key } });

            clearCart();
            Alert.alert('Order Placed!', 'Your order has been placed successfully.', [
                { text: 'View Orders', onPress: () => router.push('/orders') }
            ]);
        } catch (err: any) {
            if (err.response?.status === 409) void quote.refetch();
            Alert.alert('Checkout Error', err.response?.data?.message || 'Something went wrong');
        } finally {
            submitting.current = false;
            setLoading(false);
        }
    };

    const handleSavePhone = async () => {
        if (!phoneNumber || phoneNumber.replace(/\D/g, '').length < 10) {
            Alert.alert('Invalid Number', 'Please enter a valid 10-digit phone number.');
            return;
        }
        setSavingPhone(true);
        try {
            const res = await api.put('/api/user/profile', {
                name: user.name || 'User',
                phone: phoneNumber.replace(/\D/g, '')
            });
            await login(res.data.user, token!);
            setShowPhoneModal(false);
            Alert.alert('Success', 'Phone number saved! You can now place your order.', [
                { text: 'Place Order', onPress: () => handleCheckout() }
            ]);
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Could not save phone number');
        } finally {
            setSavingPhone(false);
        }
    };

    const actionDisabled = loading || (delivery && (!ready || quote.isFetching));
    const actionLabel = !delivery ? t('Continue to delivery')
        : quote.isFetching ? t('Checking…')
        : !gpsLocation ? t('Choose address')
        : !locationReady ? t('Change address')
        : user ? t('Place order') : t('Sign in to order');

    if (cartItems.length === 0) {
        return (
            <View className="flex-1 bg-slate-50 items-center justify-center px-6">
                <View className="w-32 h-32 bg-emerald-50 rounded-full items-center justify-center mb-6 border-8 border-emerald-100/50">
                    <ShoppingBag size={48} color="#10b981" strokeWidth={1.5} />
                </View>
                <Text className="text-[22px] font-black text-slate-900 mb-2 text-center tracking-tight">{t('Your cart is empty')}</Text>
                <Text className="text-[14px] font-semibold text-slate-500 mb-8 text-center leading-relaxed max-w-[250px]">
                    Looks like you haven't added anything to your cart yet.
                </Text>
                <TouchableOpacity
                    onPress={() => router.push('/')}
                    className="w-full bg-emerald-600 px-6 py-4 rounded-2xl shadow-sm flex-row justify-center items-center active:bg-emerald-700"
                >
                    <Text className="text-white font-black text-[15px] uppercase tracking-widest">Start Shopping</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <View className="flex-1 bg-slate-50">
            {/* Header */}
            <View className="bg-white border-b border-slate-100 pt-12 px-4 pb-4 shadow-sm flex-row items-center gap-3">
                <TouchableOpacity disabled={loading} accessibilityLabel={delivery ? 'Back to items' : 'Go back'}
                    onPress={() => delivery ? setDelivery(false) : router.back()} className="p-1">
                    <ArrowLeft size={24} color="#0f172a" />
                </TouchableOpacity>
                <Text className="flex-1 text-[18px] font-black text-slate-900">{delivery ? t('Delivery & payment') : t('Your cart')}</Text>
                <Text className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900">
                    {t(delivery ? 'Step 2 of 2' : 'Step 1 of 2')}
                </Text>
            </View>

            <ScrollView key={delivery ? "delivery" : "items"}
                className="flex-1 px-4 pt-4"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 120 }}
            >
                {!delivery ? (
                    <CartItems busy={loading}
                        cartItems={cartItems}
                        updateQuantity={updateQuantity}
                        removeFromCart={removeFromCart}
                    />
                ) : (
                    <>
                        <CartLocation visible={picker} setVisible={setPicker} destination={gpsLocation} busy={loading || !ready} quoting={quote.isFetching}
                            error={quote.isError ? (quote.error as any)?.response?.data?.message || 'Delivery check failed.' : ''}
                            retry={() => quote.refetch()} />

                        <View className="bg-white rounded-2xl p-4 mb-4 gap-3 border border-slate-200">
                            <View className="flex-row items-center gap-2">
                                <View className="bg-amber-50 rounded-xl p-2"><Users size={17} color="#a35a00" /></View>
                                <Text className="flex-1 text-base font-bold text-slate-900">{t('Who will receive the order?')}</Text>
                            </View>
                            <View className="flex-row gap-2">
                                {[false, true].map(value => (
                                    <TouchableOpacity key={String(value)} disabled={loading} accessibilityRole="radio"
                                        accessibilityState={{ checked: other === value }} onPress={() => setOther(value)}
                                        className={other === value ? 'flex-1 items-center rounded-xl bg-emerald-50 border border-emerald-600 py-3' : 'flex-1 items-center rounded-xl border border-slate-200 py-3'}>
                                        <Text className="font-semibold">{t(value ? 'Someone else' : 'Myself')}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            {other && <>
                                <TextInput className="bg-slate-50 rounded-xl p-3" placeholder={t('Recipient name')} maxLength={80}
                                    editable={!loading} value={recipientName} onChangeText={setRecipientName} />
                                <TextInput className="bg-slate-50 rounded-xl p-3" placeholder={t('Recipient mobile number')} maxLength={10}
                                    editable={!loading} keyboardType="phone-pad" value={recipientPhone} onChangeText={v => setRecipientPhone(v.replace(/\D/g, ''))} />
                                <Text className="text-slate-600">The vendor can call the recipient. Share the delivery OTP from My Orders when the order arrives.</Text>
                            </>}
                            <TouchableOpacity onPress={() => setNoteOpen(!noteOpen)} accessibilityRole="button"
                                accessibilityState={{ expanded: noteOpen }} className="border-t border-slate-100 pt-3 flex-row items-center gap-2">
                                <MessageSquare size={16} color="#146342" />
                                <Text className="flex-1 font-semibold text-emerald-800">{instructions.trim() ? t('Edit delivery note') : t('Add delivery note')}</Text>
                                <ChevronDown size={18} color="#146342" style={{ transform: [{ rotate: noteOpen ? '180deg' : '0deg' }] }} />
                            </TouchableOpacity>
                            {noteOpen && <TextInput editable={!loading}
                                className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-[14px] text-slate-900 font-medium"
                                placeholder="Any special request for the shop? (Optional)"
                                placeholderTextColor="#94a3b8"
                                multiline
                                numberOfLines={3}
                                textAlignVertical="top"
                                value={instructions}
                                onChangeText={setInstructions}
                            />}
                        </View>

                        <CartSummary
                            cartTotal={getTotal()}
                            deliveryFee={deliveryFee}
                            pendingLabel={!gpsLocation ? t('Choose address') : quote.isError ? 'Unavailable' : t('Checking…')}
                        />
                    </>
                )}
            </ScrollView>

            {/* Bottom Checkout Bar */}
            <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-slate-100 p-4 shadow-lg flex-row items-center justify-between pb-8">
                <View>
                    <Text className="text-[12px] font-semibold text-slate-500 mb-0.5">{delivery && locationReady ? t('Cash on delivery') : t('Items subtotal')}</Text>
                    <Text className="text-[20px] font-black text-slate-900 leading-none">
                        ₹{Number((getTotal() + (delivery ? deliveryFee ?? 0 : 0)).toFixed(2))}
                    </Text>
                </View>
                <TouchableOpacity
                    key={delivery ? 'checkout' : 'continue'}
                    onPress={() => {
                        if (!delivery) setDelivery(true);
                        else if (!locationReady) setPicker(true);
                        else void handleCheckout();
                    }}
                    disabled={actionDisabled}
                    className={`h-12 px-4 rounded-xl flex-row items-center justify-center shadow-sm
                    ${actionDisabled ? 'bg-slate-200' : 'bg-amber-400'}`}
                >
                    {loading ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                        <Text className={`text-[15px] font-black ${actionDisabled ? 'text-slate-400' : 'text-slate-900'}`}>
                            {actionLabel}
                        </Text>
                    )}
                </TouchableOpacity>
            </View>

            {/* Phone Number Modal */}
            <Modal visible={showPhoneModal} onRequestClose={() => { if (!savingPhone) setShowPhoneModal(false); }} transparent animationType="fade">
                <View className="flex-1 bg-black/60 items-center justify-center px-4">
                    <View className="bg-white w-full rounded-3xl p-6 shadow-xl">
                        <View className="items-center mb-6">
                            <View className="w-16 h-16 bg-amber-50 rounded-full items-center justify-center mb-3">
                                <Text className="text-2xl">📱</Text>
                            </View>
                            <Text className="text-[20px] font-black text-slate-900 text-center">Add Phone Number</Text>
                            <Text className="text-[14px] text-slate-500 text-center mt-2 font-medium">
                                We need your phone number to coordinate the delivery for your first order.
                            </Text>
                        </View>

                        <View className="mb-6">
                            <Text className="text-[12px] font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Mobile Number</Text>
                            <TextInput
                                className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-[16px] text-slate-900 font-bold tracking-wider"
                                placeholder="10-digit mobile number"
                                placeholderTextColor="#94a3b8"
                                keyboardType="number-pad"
                                maxLength={10}
                                value={phoneNumber}
                                onChangeText={setPhoneNumber}
                                autoFocus
                            />
                        </View>

                        <View className="flex-row gap-3">
                            <TouchableOpacity
                                onPress={() => setShowPhoneModal(false)}
                                disabled={savingPhone}
                                className="flex-1 py-4 bg-slate-100 rounded-xl items-center"
                            >
                                <Text className="text-slate-600 font-bold text-[15px]">{t('Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={handleSavePhone}
                                disabled={savingPhone}
                                className="flex-1 py-4 bg-emerald-600 rounded-xl items-center flex-row justify-center gap-2"
                            >
                                {savingPhone ? <ActivityIndicator size="small" color="white" /> : null}
                                <Text className="text-white font-bold text-[15px]">Save & Continue</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}
