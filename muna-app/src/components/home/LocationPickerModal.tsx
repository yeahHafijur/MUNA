import { usePreferences } from '../../hooks/usePreferences';
import React, { useRef, useState } from 'react';
import { type GestureResponderEvent, useWindowDimensions, Modal, View, Text, TextInput, ScrollView, Pressable, Linking, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { MapPin, X, Navigation, Map, Search } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePicker } from '@/hooks/usePicker';
import { deliveryMap, startPan } from '@/utils/deliveryMap';

type Props = { shopId?: string | null; visible: boolean; saveByDefault?: boolean; onClose: () => void };

function PinMap({ picker: p, onDrag }: { picker: ReturnType<typeof usePicker>; onDrag: (active: boolean) => void }) {
    const [width, resize] = useState(0);
    const window = useWindowDimensions();
    const height = Math.round(Math.max(220, Math.min(window.height * 0.47, window.height - 390)));
    const { t } = usePreferences();
    const [failed, setFailed] = useState(false);
    const [draft, setDraft] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
    const pan = useRef<ReturnType<typeof startPan> | null>(null);
    const touches = (event: GestureResponderEvent) =>
        event.nativeEvent.touches.map(t => ({ x: t.pageX, y: t.pageY }));
    if (!p.pin) return null;
    const center = draft || p.pin;
    const level = draft?.zoom ?? p.zoom;
    const { tiles } = deliveryMap(center, level, width, height);
    return <>
        <View className="relative overflow-hidden bg-slate-100" style={{ height }}>
            <View accessibilityLabel="Delivery map. Drag under the pin or tap to move."
                style={{ flex: 1 }} onLayout={event => resize(event.nativeEvent.layout.width)}
                onStartShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={event => {
                    onDrag(true);
                    if (p.pin) pan.current = startPan(p.pin, p.zoom, touches(event));
                }}
                onResponderStart={event => { pan.current?.update(touches(event)); }}
                onResponderMove={event => {
                    if (pan.current) setDraft(pan.current.update(touches(event)));
                }}
                onResponderEnd={event => { pan.current?.update(touches(event)); }}
                onResponderTerminate={() => { onDrag(false); pan.current = null; setDraft(null); }}
                onResponderRelease={({ nativeEvent: e }) => {
                    onDrag(false);
                    if (!pan.current) return;
                    const result = pan.current.finish(e.locationX - width / 2, e.locationY - height / 2);
                    p.setPin({ lat: result.lat, lng: result.lng, label: 'Map pin' });
                    p.setZoom(result.zoom);
                    pan.current = null;
                    setDraft(null);
                }}>
                <View pointerEvents="none" style={{ flex: 1 }}>
                    {width > 0 && tiles.map(tile => <Image key={tile.url}
                        source={{ uri: tile.url, headers: { 'User-Agent': 'MUNA-Delivery/1.0 (+https://www.munahut.in)' } }}
                        cachePolicy="disk" onError={() => setFailed(true)}
                        style={{ position: 'absolute', width: 256, height: 256, left: tile.left, top: tile.top }} />)}
                    <View style={{ position: 'absolute', left: width / 2 - 21, top: height / 2 - 42 }}>
                        <MapPin size={42} color="white" fill="#b45309" strokeWidth={1.6}/>
                    </View>
                </View>
            </View>
            <Pressable className="absolute left-3 top-3 bg-white rounded-xl flex-row gap-2 items-center p-3 shadow-sm"
                onPress={() => p.setPin(null)}>
                <Search size={17} color="#334155"/><Text className="font-semibold">{t('Search another area')}</Text>
            </Pressable>
            <View className="absolute right-3 top-3 bg-white rounded-xl shadow-sm">
                {[1, -1].map(step => <Pressable key={step} accessibilityLabel={step > 0 ? 'Zoom in' : 'Zoom out'}
                    className="w-11 h-11 items-center justify-center"
                    onPress={() => p.setZoom(Math.min(19, Math.max(3, level + step)))}>
                    <Text className="text-xl">{step > 0 ? '+' : '−'}</Text>
                </Pressable>)}
                <Pressable accessibilityLabel="Use current location" className="w-11 h-11 items-center justify-center" onPress={p.gps}>
                    <Navigation size={18} color="#047857"/>
                </Pressable>
            </View>
            <Text className="absolute bottom-0 right-0 bg-white text-xs px-1" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap contributors</Text>
        </View>
        <View className="px-4 pt-3 gap-1">
            <Text accessibilityLiveRegion="polite" className="font-bold text-slate-900">{draft ? 'Release to update the address' : p.hint}</Text>
            {!draft && !!p.coverage && <Text className="text-slate-700">{p.coverage}</Text>}
            <Text className="text-xs text-slate-500">{failed ? 'Some tiles failed to load. Check the pin before confirming.' : 'Drag the map under the pin · Pinch to zoom'}</Text>
            <Text className="text-xs text-slate-500">{center.lat.toFixed(6)}, {center.lng.toFixed(6)}</Text>
        </View>
    </>;
}

function Picker({ onClose, saveByDefault, shopId }: Omit<Props, 'visible'>) {
    const { t } = usePreferences();
    const p = usePicker(onClose, saveByDefault, shopId);
    const [dragging, setDragging] = useState(false);
    const field = 'min-h-12 rounded-xl border border-slate-200 px-3 py-3 bg-white text-base text-slate-900';
    return <Modal visible animationType="slide" onRequestClose={() => { if (!p.busy) onClose(); }}>
        <SafeAreaView className="flex-1 bg-white">
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView scrollEnabled={!dragging} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: p.pin ? 0 : 20 }}>
                    <View pointerEvents={p.busy ? 'none' : 'auto'} className={p.pin ? "gap-1" : "gap-4"}>
                        <View className={p.pin ? "px-4 py-2 flex-row justify-between items-center" : "flex-row justify-between items-center"}>
                            <Text className="text-xl text-slate-900 font-bold">{p.pin ? t('Select delivery location') : t('Delivering to')}</Text>
                            <Pressable accessibilityLabel="Close" onPress={onClose} className="p-2"><X size={22} color="#334155" /></Pressable>
                        </View>
                        {p.pin ? <>
                            <PinMap picker={p} onDrag={setDragging} />
                            <View className="px-4 pt-2 gap-2">
                            <Text className="font-semibold text-slate-800">{t('Delivery address')}</Text>
                            <TextInput className={field} placeholder={t('House, road and landmark')} value={p.address} maxLength={400} onChangeText={p.setAddress}/>
                            {p.user && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: p.save }} onPress={() => p.setSave(!p.save)}>
                                <Text className="text-emerald-800 font-semibold py-2">{p.save ? '☑' : '☐'} {t('Save this address')}</Text>
                            </Pressable>}
                            {p.user && p.save && <TextInput className={field} placeholder="Home, Parents or Hostel" maxLength={60} value={p.name} onChangeText={p.setName}/>}
                            <Pressable className="bg-emerald-700 rounded-xl p-4" disabled={p.zoom < 15} onPress={p.confirm}>
                                <Text className="text-center text-white font-bold">{p.zoom < 15 ? t('Zoom in to confirm') : t('Confirm location')}</Text>
                            </Pressable>
                            </View>
                        </> : <>
                            <View className="flex-row gap-2">
                                <TextInput style={{ flex: 1 }} className={field} placeholder={t('Village, town, PIN or lat, lng')} value={p.area} maxLength={100}
                                    onChangeText={p.setArea} returnKeyType="search" onSubmitEditing={p.search}/>
                                <Pressable className="bg-amber-400 p-3 rounded-xl" accessibilityLabel="Search areas" onPress={p.search}>
                                    <Search size={22} color="#1e293b" />
                                </Pressable>
                            </View>
                            {p.results.map((item,i) => <Text key={i} className="text-slate-800 py-2" onPress={() => p.start(item)}>{item.label}</Text>)}
                            <Pressable className="flex-row gap-2 items-center py-2" onPress={p.gps}>
                                <Navigation size={18} color="#047857"/><Text className="font-bold text-emerald-800">{t('Use current location')}</Text>
                            </Pressable>
                            <Pressable className="flex-row gap-2 items-center py-2" onPress={p.map}>
                                <Map size={18} color="#047857"/><Text className="font-bold text-emerald-800">{t('Choose on map')}</Text>
                            </Pressable>
                            {!!p.saved.length && <Text className="text-xs uppercase text-slate-500 font-bold">{t('Saved addresses')}</Text>}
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
                        {!p.pin && <Text className="text-slate-500 text-xs underline" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap contributors</Text>}
                        <Text className="text-slate-500 text-xs underline text-center py-2" onPress={() => Linking.openURL('https://www.geonames.org/')}>Places adapted from GeoNames (CC BY 4.0)</Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    </Modal>;
}

export default function LocationPickerModal({ visible, onClose, saveByDefault, shopId }: Props) {
    return visible ? <Picker shopId={shopId} onClose={onClose} saveByDefault={saveByDefault} /> : null;
}
