import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MapPin } from 'lucide-react-native';
import type { Destination } from '@/hooks/useDestination';
import LocationPickerModal from '@/components/home/LocationPickerModal';

type Props = {
    destination?: Destination | null;
    busy: boolean;
    quoting: boolean;
    error: string;
    retry: () => void;
};

export default function CartLocation({ destination, busy, quoting, error, retry }: Props) {
    const [visible, setVisible] = useState(false);
    return (
        <View className="bg-white rounded-3xl p-5 mb-5 gap-3 border border-slate-100">
            <View className="flex-row gap-2 items-center">
                <MapPin size={18} color="#b45309" />
                <Text className="font-bold text-slate-900">Deliver to</Text>
            </View>
            {destination && <Text className="font-semibold">{destination.label}</Text>}
            {!!destination?.address && destination.address !== destination.label &&
                <Text className="text-slate-600">{destination.address}</Text>}
            {quoting && <Text>Checking delivery…</Text>}
            {!!error && <Text className="text-red-700">{error}</Text>}
            {!!error && <Text className="font-bold text-emerald-800" onPress={retry}>Retry delivery check</Text>}
            <TouchableOpacity disabled={busy} className="bg-amber-50 rounded-xl p-3" onPress={() => setVisible(true)}>
                <Text className="font-semibold text-amber-900">{destination ? 'Change delivery location' : 'Choose delivery location'}</Text>
            </TouchableOpacity>
            <LocationPickerModal visible={visible} onClose={() => setVisible(false)} />
        </View>
    );
}
