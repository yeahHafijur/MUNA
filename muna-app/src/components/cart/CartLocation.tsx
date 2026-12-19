import { usePreferences } from '../../hooks/usePreferences';
import React from 'react';
import { useCart } from '@/context/CartContext';
import { View, Text, TouchableOpacity } from 'react-native';
import { MapPin } from 'lucide-react-native';
import type { Destination } from '@/hooks/useDestination';
import LocationPickerModal from '@/components/home/LocationPickerModal';

type Props = {
    destination?: Destination | null;
    visible: boolean;
    setVisible: (value: boolean) => void;
    busy: boolean;
    quoting: boolean;
    error: string;
    retry: () => void;
};

export default function CartLocation({ visible, setVisible, destination, busy, quoting, error, retry }: Props) {
    const { cartShopId } = useCart();
    const { t } = usePreferences();
    return (
        <View className="bg-white rounded-2xl p-4 mb-4 gap-3 border border-slate-200">
            <View className="flex-row gap-2 items-center">
                <View className="bg-amber-50 rounded-xl p-2"><MapPin size={17} color="#a35a00" /></View>
                <Text className="flex-1 font-bold text-base text-slate-900">{t('Delivery address')}</Text>
                <TouchableOpacity disabled={busy} className="border border-slate-200 rounded-xl px-3 py-2" onPress={() => setVisible(true)}>
                    <Text className="font-semibold text-emerald-800">{destination ? t('Change') : t('Choose')}</Text>
                </TouchableOpacity>
            </View>
            {!destination && <Text className="text-slate-600">{t('Search a village, town or PIN')}</Text>}
            {destination && <Text className="font-semibold">{destination.label}</Text>}
            {!!destination?.address && destination.address !== destination.label &&
                <Text className="text-slate-600">{destination.address}</Text>}
            {quoting && <Text>{t('Checking delivery…')}</Text>}
            {!!error && <Text className="text-red-700">{error}</Text>}
            {!!error && <Text className="font-bold text-emerald-800" onPress={retry}>Retry delivery check</Text>}
            <LocationPickerModal shopId={cartShopId} visible={visible} onClose={() => setVisible(false)} />
        </View>
    );
}
