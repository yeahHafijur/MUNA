import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Linking, Alert, Image } from 'react-native';

interface VendorOrderCardProps {
    order: any;
    updatingStatusId: string | null;
    requestConfirm: (orderId: string, newStatus: string) => void;
}

const VendorOrderCard: React.FC<VendorOrderCardProps> = ({ order, updatingStatusId, requestConfirm }) => {
    
    const handleWhatsAppShare = () => {
        const itemsList = order.items.map((i: any) => `${i.quantity}x ${i.name} (₹${i.price * i.quantity})`).join('\n');
        let mapsLink = "Not available";
        if (order.deliveryLocation?.lat && order.deliveryLocation?.lng) {
            mapsLink = `https://www.google.com/maps/search/?api=1&query=${order.deliveryLocation.lat},${order.deliveryLocation.lng}`;
        }
        let textToEncode = `*🚨 NEW DELIVERY ORDER 🚨*\n\n` +
            `*Order ID:* #${order._id.slice(-5).toUpperCase()}\n` +
            `*Customer:* ${(order.recipient?.name || order.customerId?.name) || 'Guest'}\n` +
            `*Phone:* ${(order.recipient?.phone || order.customerId?.phone) || 'N/A'}\n\n` +
            `*Address:* ${order.deliveryLocation?.address || 'N/A'}\n` +
            `*📍 Map:* ${mapsLink}\n\n` +
            `*📦 Items:*\n${itemsList}\n\n`;
        if (order.instructions && order.instructions.trim() !== '') {
            textToEncode += `*📝 Instructions:*\n${order.instructions.trim()}\n\n`;
        }
        textToEncode += `*Total:* ₹${order.totalAmount}`;
        
        Linking.openURL(`whatsapp://send?text=${encodeURIComponent(textToEncode)}`).catch(() => {
            Alert.alert("WhatsApp not found", "Make sure WhatsApp is installed on your device.");
        });
    };

    const openMap = (lat: number, lng: number) => {
        Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
    };

    return (
        <View className="bg-white border border-slate-200 shadow-sm rounded-2xl p-4 flex-col mb-4">
            <View className="flex-row justify-between items-center mb-3">
                <Text className="text-[12px] font-bold text-slate-500 uppercase tracking-widest">#{order._id.slice(-5).toUpperCase()}</Text>
                <Text className="text-[16px] font-bold text-slate-900">₹{order.totalAmount}</Text>
            </View>

            <View className="flex-col mb-3">
                <Text className="text-[15px] font-bold text-slate-900">{order.recipient ? 'Deliver to ' + order.recipient.name : order.customerId?.name || 'Guest'}</Text>
                <Text className="text-[13px] font-medium text-slate-500">{(order.recipient?.phone || order.customerId?.phone) || 'N/A'}</Text>
            </View>

            <View className="bg-slate-50 rounded-xl p-3 border border-slate-100 mb-3">
                {order.items.map((i: any) => (
                    <View key={i._id} className="flex-row items-center py-2 flex-1 border-b border-slate-100 last:border-0">
                        {i.productId?.image ? (
                            <View className="w-10 h-10 rounded-lg overflow-hidden bg-slate-200 mr-3 border border-slate-200">
                                <Image source={{ uri: i.productId.image }} style={{ width: '100%', height: '100%' }} />
                            </View>
                        ) : (
                            <View className="w-10 h-10 rounded-lg bg-slate-200 mr-3 border border-slate-200 items-center justify-center">
                                <Text className="text-[16px]">📦</Text>
                            </View>
                        )}
                        <Text className="font-bold text-slate-400 mr-2">{i.quantity}×</Text>
                        <Text className="text-[13px] font-medium text-slate-700 flex-1">{i.name}</Text>
                    </View>
                ))}
            </View>

            {order.instructions && order.instructions.trim() !== '' && (
                <View className="bg-amber-50 border border-amber-100 rounded-xl p-3 mb-3">
                    <Text className="text-[11px] font-bold uppercase text-amber-700/80 tracking-wider mb-1">📝 Instructions</Text>
                    <Text className="text-[13px] font-medium text-amber-900">{order.instructions}</Text>
                </View>
            )}

            {order.deliveryLocation?.address && (
                <TouchableOpacity 
                    className="mb-4"
                    onPress={() => {
                        if (order.deliveryLocation?.lat && order.deliveryLocation?.lng) {
                            openMap(order.deliveryLocation.lat, order.deliveryLocation.lng);
                        }
                    }}
                >
                    <Text className={`text-[12px] font-medium ${order.deliveryLocation?.lat ? 'text-blue-600' : 'text-slate-500'}`}>
                        📍 {order.deliveryLocation.address}
                    </Text>
                </TouchableOpacity>
            )}

            {/* Call Customer */}
            {(order.recipient?.phone || order.customerId?.phone) && order.status !== 'delivered' && order.status !== 'cancelled' && (
                <TouchableOpacity
                    className="mb-3 bg-blue-50 border border-blue-200 rounded-xl p-3 flex-row items-center justify-center gap-2"
                    onPress={() => Linking.openURL(`tel:${(order.recipient?.phone || order.customerId.phone)}`)}
                >
                    <Text className="text-[16px]">📞</Text>
                    <Text className="text-blue-800 font-bold text-[13px]">{order.recipient ? 'Call recipient' : 'Call customer'}</Text>
                </TouchableOpacity>
            )}

            <View className="pt-4 border-t border-slate-100 flex-row gap-3">
                {updatingStatusId === order._id ? (
                    <View className="flex-1 py-3 items-center justify-center bg-slate-50 rounded-xl flex-row gap-2 border border-slate-100">
                        <ActivityIndicator size="small" color="#94a3b8" />
                        <Text className="text-[13px] font-bold text-slate-500">Updating...</Text>
                    </View>
                ) : (
                    <>
                        {order.status === 'pending' && (
                            <>
                                <TouchableOpacity className="flex-1 bg-emerald-50 border border-emerald-200 py-3 rounded-xl items-center" onPress={() => requestConfirm(order._id, 'accepted')}>
                                    <Text className="text-[13px] font-bold text-emerald-700">Accept</Text>
                                </TouchableOpacity>
                                <TouchableOpacity className="flex-1 bg-rose-50 border border-rose-200 py-3 rounded-xl items-center" onPress={() => requestConfirm(order._id, 'cancelled')}>
                                    <Text className="text-[13px] font-bold text-rose-700">Reject</Text>
                                </TouchableOpacity>
                            </>
                        )}
                        {order.status === 'accepted' && (
                            <>
                                <TouchableOpacity className="flex-1 bg-slate-900 py-3 rounded-xl items-center shadow-sm" onPress={() => requestConfirm(order._id, 'preparing')}>
                                    <Text className="text-[13px] font-bold text-white">Start Preparing</Text>
                                </TouchableOpacity>
                                <TouchableOpacity className="flex-1 bg-emerald-50 border border-emerald-200 py-3 rounded-xl items-center" onPress={handleWhatsAppShare}>
                                    <Text className="text-[13px] font-bold text-emerald-700">WhatsApp</Text>
                                </TouchableOpacity>
                            </>
                        )}
                        {order.status === 'preparing' && (
                            <>
                                <TouchableOpacity className="flex-1 bg-slate-900 py-3 rounded-xl items-center shadow-sm" onPress={() => requestConfirm(order._id, 'out_for_delivery')}>
                                    <Text className="text-[13px] font-bold text-white">Dispatch</Text>
                                </TouchableOpacity>
                                <TouchableOpacity className="flex-1 bg-emerald-50 border border-emerald-200 py-3 rounded-xl items-center" onPress={handleWhatsAppShare}>
                                    <Text className="text-[13px] font-bold text-emerald-700">WhatsApp</Text>
                                </TouchableOpacity>
                            </>
                        )}
                        {order.status === 'out_for_delivery' && (
                            <TouchableOpacity className="flex-1 bg-slate-900 py-3.5 rounded-xl items-center shadow-sm" onPress={() => requestConfirm(order._id, 'delivered')}>
                                <Text className="text-[14px] font-bold text-white">Verify & Deliver</Text>
                            </TouchableOpacity>
                        )}
                    </>
                )}
            </View>
        </View>
    );
};

export default React.memo(VendorOrderCard);
