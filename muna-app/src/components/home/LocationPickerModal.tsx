import React, { useState } from 'react';
import { Modal, View, Text, TextInput, ScrollView, Pressable, Linking, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { MapPin, X, Navigation, Map, Search } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePicker } from '@/hooks/usePicker';
import { deliveryMap } from '@/utils/deliveryMap';

type Props = { visible: boolean; saveByDefault?: boolean; onClose: () => void };

function PinMap({ picker: p }: { picker: ReturnType<typeof usePicker> }) {
    const [width, resize] = useState(0);
    const [failed, setFailed] = useState(false);
    if (!p.pin) return null;
    const { tiles, move } = deliveryMap(p.pin, p.zoom, width, 220);
    return <>
        <View className="relative overflow-hidden rounded-2xl bg-slate-100">
            <Pressable accessibilityLabel="Choose delivery pin on map" style={{ height: 220 }}
                onLayout={event => resize(event.nativeEvent.layout.width)}
                onPress={({ nativeEvent: e }) => p.setPin({ ...move(e.locationX - width / 2, e.locationY - 110), label: 'Map pin' })}>
                <View pointerEvents="none" style={{ flex: 1 }}>
                    {width > 0 && tiles.map(tile => <Image key={tile.url}
                        source={{ uri: tile.url, headers: { 'User-Agent': 'MUNA-Delivery/1.0 (+https://www.munahut.in)' } }}
                        cachePolicy="disk" onError={() => setFailed(true)}
                        style={{ position: 'absolute', width: 256, height: 256, left: tile.left, top: tile.top }} />)}
                    <View style={{ position: 'absolute', left: width / 2 - 17, top: 76 }}>
                        <MapPin size={34} color="white" fill="#b45309"/>
                    </View>
                </View>
            </Pressable>
            <View className="absolute right-2 top-2 bg-white rounded-xl">
                {[1, -1].map(step => <Pressable key={step} accessibilityLabel={step > 0 ? 'Zoom in' : 'Zoom out'}
                    className="w-11 h-11 items-center justify-center"
                    onPress={() => p.setZoom(Math.min(19, Math.max(3, p.zoom + step)))}>
                    <Text className="text-xl">{step > 0 ? '+' : '−'}</Text>
                </Pressable>)}
            </View>
        </View>
        <Text className="text-sm text-slate-600">{failed ? 'Map unavailable. Check coordinates or enter a pin manually.' : 'Tap the map to move the pin. Zoom in to check the entrance.'}</Text>
        <Text className="text-xs text-slate-600">{p.pin.lat.toFixed(6)}, {p.pin.lng.toFixed(6)}</Text>
    </>;
}

function Picker({ onClose, saveByDefault }: Omit<Props, 'visible'>) {
    const p = usePicker(onClose, saveByDefault);
    const field = 'min-h-12 rounded-xl border border-slate-200 px-3 py-3 bg-white text-base text-slate-900';
    return <Modal visible animationType="slide" onRequestClose={() => { if (!p.busy) onClose(); }}>
        <SafeAreaView className="flex-1 bg-white">
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20 }}>
                    <View pointerEvents={p.busy ? 'none' : 'auto'} className="gap-4">
                        <View className="flex-row justify-between items-center">
                            <Text className="text-xl text-slate-900 font-bold">{p.pin ? 'Confirm delivery pin' : 'Deliver to'}</Text>
                            <Pressable accessibilityLabel="Close" onPress={onClose} className="p-2"><X size={22} color="#334155" /></Pressable>
                        </View>
                        {p.pin ? <>
                            <PinMap picker={p} />
                            <TextInput className={field} placeholder="House, road and landmark" value={p.address} maxLength={400} onChangeText={p.setAddress}/>
                            {p.user && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: p.save }} onPress={() => p.setSave(!p.save)}>
                                <Text className="text-emerald-800 font-semibold py-2">{p.save ? '☑' : '☐'} Save this address</Text>
                            </Pressable>}
                            {p.user && p.save && <TextInput className={field} placeholder="Home, Parents or Hostel" maxLength={60} value={p.name} onChangeText={p.setName}/>}
                            <Pressable className="bg-emerald-700 rounded-xl p-4" disabled={p.zoom < 15} onPress={p.confirm}>
                                <Text className="text-center text-white font-bold">{p.zoom < 15 ? 'Zoom in to confirm' : 'Deliver here'}</Text>
                            </Pressable>
                            <Text className="text-center p-2" onPress={() => p.setPin(null)}>Back to locations</Text>
                        </> : <>
                            <View className="flex-row gap-2">
                                <TextInput style={{ flex: 1 }} className={field} placeholder="Village, town, PIN or lat, lng" value={p.area} maxLength={100}
                                    onChangeText={p.setArea} returnKeyType="search" onSubmitEditing={p.search}/>
                                <Pressable className="bg-amber-400 p-3 rounded-xl" accessibilityLabel="Search areas" onPress={p.search}>
                                    <Search size={22} color="#1e293b" />
                                </Pressable>
                            </View>
                            {p.results.map((item,i) => <Text key={i} className="text-slate-800 py-2" onPress={() => p.start(item)}>{item.label}</Text>)}
                            <Pressable className="flex-row gap-2 items-center py-2" onPress={p.gps}>
                                <Navigation size={18} color="#047857"/><Text className="font-bold text-emerald-800">Use current location</Text>
                            </Pressable>
                            <Pressable className="flex-row gap-2 items-center py-2" onPress={p.map}>
                                <Map size={18} color="#047857"/><Text className="font-bold text-emerald-800">Choose on map</Text>
                            </Pressable>
                            {!!p.saved.length && <Text className="text-xs uppercase text-slate-500 font-bold">Saved addresses</Text>}
                            {p.saved.map(item => <Pressable key={item._id} className="flex-row items-center gap-3 py-2"
                                onPress={() => p.select({ lat:item.lat, lng:item.lng, label:item.name, address:item.address, savedId:item._id })}>
                                <MapPin size={18} color="#b45309"/>
                                <View className="flex-1"><Text className="font-bold text-slate-900">{item.name}{p.destination?.savedId === item._id && ' ✓'}</Text>
                                    <Text className="text-slate-500">{item.address}</Text></View>
                            </Pressable>)}
                            {!p.results.length && p.areas.length > 0 && <View>
                                <Text className="text-xs font-bold uppercase text-slate-500">Explore nearby areas</Text>
                                {p.areas.map(place => <Text className="text-slate-800 py-2" key={place.label}
                                    onPress={() => p.start(place, 13)}>{place.label}</Text>)}
                            </View>}
                        </>}
                        {p.busy && <ActivityIndicator/>}
                        {!!p.error && <Text className="text-red-700">{p.error}</Text>}
                        <Text className="text-slate-500 text-xs underline" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap contributors</Text>
                        <Text className="text-slate-500 text-xs underline" onPress={() => Linking.openURL('https://www.geonames.org/')}>Places adapted from GeoNames (CC BY 4.0)</Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    </Modal>;
}

export default function LocationPickerModal({ visible, onClose, saveByDefault }: Props) {
    return visible ? <Picker onClose={onClose} saveByDefault={saveByDefault} /> : null;
}
