import React, { useRef, useState } from 'react';
import {
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import api from '@/api/api';
import { marketError, marketRetryId } from '@/api/marketplace';
import {
    useNativeMarketLocation,
    useMarketAccountGuard,
} from '@/hooks/useMarketLifecycle';
import { useAuth } from '@/context/AuthContext';
import { MarketScreen } from '@/components/market/MarketUI';
import Button from '@/components/ui/Button';

export default function PostMarketItem() {
    const { user } = useAuth(),
        isCurrentAccount = useMarketAccountGuard();
    const router = useRouter(),
        client = useQueryClient(),
        gps = useNativeMarketLocation();
    const [title, setTitle] = useState(''),
        [price, setPrice] = useState(''),
        [description, setDescription] = useState(''),
        [area, setArea] = useState('');
    const [hours, setHours] = useState(24),
        [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null),
        [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    const lock = useRef(false),
        retry = useRef({ signature: '', id: '' });
    const pick = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [4, 3],
                quality: 0.8,
            });
            if (result.canceled) return;
            const asset = result.assets[0];
            if (
                (asset.fileSize || 0) > 5 * 1024 * 1024 ||
                (asset.mimeType &&
                    !['image/jpeg', 'image/png', 'image/webp'].includes(
                        asset.mimeType,
                    ))
            )
                throw new Error('Choose a JPG, PNG or WebP image up to 5 MB');
            setPhoto(asset);
            setError('');
        } catch (error) {
            setError(marketError(error));
        }
    };
    const submit = async () => {
        if (lock.current) return;
        if (
            !photo ||
            !gps.location ||
            !title.trim() ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0.01 ||
            Number(price) > 10000000
        ) {
            setError('Add a title, valid price, photo and location');
            return;
        }
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            const fields = {
                title: title.trim(),
                price: String(Number(price)),
                description: description.trim(),
                area: area.trim(),
                latitude: String(gps.location.lat),
                longitude: String(gps.location.lng),
                durationHours: String(hours),
            };
            const signature = JSON.stringify({ ...fields, photo: photo.uri });
            if (retry.current.signature !== signature)
                retry.current = { signature, id: marketRetryId() };
            const form = new FormData();
            Object.entries(fields).forEach(([key, value]) =>
                form.append(key, value),
            );
            form.append('clientRequestId', retry.current.id);
            if (Platform.OS === 'web')
                form.append(
                    'image',
                    await (await fetch(photo.uri)).blob(),
                    photo.fileName || 'listing.jpg',
                );
            else
                form.append('image', {
                    uri: photo.uri,
                    name: photo.fileName || 'listing.jpg',
                    type: photo.mimeType || 'image/jpeg',
                } as unknown as Blob);
            await api.post('/api/live-bazar', form, {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 45000,
            });
            if (!isCurrentAccount(user?._id)) return;
            await client.invalidateQueries({ queryKey: ['market-items'] });
            router.replace({
                pathname: '/daily-market',
                params: { view: 'mine' },
            });
        } catch (error) {
            setError(marketError(error));
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };
    const input =
        'bg-white border border-slate-200 rounded-lg px-3 py-3 text-base text-slate-900';
    return (
        <MarketScreen title="Sell an item" back="/daily-market">
            <KeyboardAvoidingView
                className="flex-1"
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{
                        padding: 20,
                        paddingBottom: 40,
                        gap: 16,
                    }}
                >
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Choose listing photo"
                        disabled={busy}
                        onPress={() => void pick()}
                        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
                    >
                        {photo ? (
                            <Image
                                source={{ uri: photo.uri }}
                                style={{ width: '100%', aspectRatio: 4 / 3 }}
                                contentFit="cover"
                            />
                        ) : (
                            <Text className="text-center text-slate-600 py-16">
                                Add photo
                            </Text>
                        )}
                    </Pressable>
                    <TextInput
                        accessibilityLabel="Listing title"
                        placeholder="Item title"
                        value={title}
                        onChangeText={setTitle}
                        maxLength={200}
                        editable={!busy}
                        className={input}
                    />
                    <TextInput
                        accessibilityLabel="Price in rupees"
                        placeholder="Price (Rs)"
                        value={price}
                        onChangeText={setPrice}
                        keyboardType="decimal-pad"
                        maxLength={12}
                        editable={!busy}
                        className={input}
                    />
                    <TextInput
                        accessibilityLabel="Description"
                        placeholder="Description"
                        value={description}
                        onChangeText={setDescription}
                        maxLength={2000}
                        multiline
                        textAlignVertical="top"
                        editable={!busy}
                        className={input}
                        style={{ minHeight: 100 }}
                    />
                    <TextInput
                        accessibilityLabel="Area"
                        placeholder="Area / locality"
                        value={area}
                        onChangeText={setArea}
                        maxLength={120}
                        editable={!busy}
                        className={input}
                    />
                    <Text className="text-sm font-bold text-slate-700">
                        Listing duration
                    </Text>
                    <View className="flex-row gap-2">
                        {[6, 24, 72, 168].map((value) => (
                            <Pressable
                                accessibilityRole="radio"
                                accessibilityState={{
                                    selected: hours === value,
                                }}
                                key={value}
                                disabled={busy}
                                onPress={() => setHours(value)}
                                className={
                                    hours === value
                                        ? 'flex-1 items-center py-3 rounded-lg bg-amber-300'
                                        : 'flex-1 items-center py-3 rounded-lg bg-slate-200'
                                }
                            >
                                <Text className="text-sm font-bold text-slate-800">
                                    {value < 24
                                        ? `${value}h`
                                        : `${value / 24}d`}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                    <Button
                        variant="secondary"
                        isLoading={gps.loading}
                        disabled={busy}
                        onPress={() => void gps.locate()}
                    >
                        {gps.location ? 'Refresh location' : 'Use my location'}
                    </Button>
                    {gps.location && (
                        <Text className="text-xs text-slate-500">
                            Location selected
                        </Text>
                    )}
                    {gps.error || error ? (
                        <Text
                            accessibilityRole="alert"
                            className="text-sm text-rose-700"
                        >
                            {error || gps.error}
                        </Text>
                    ) : null}
                    <Button
                        isLoading={busy}
                        disabled={busy || gps.loading}
                        onPress={() => void submit()}
                    >
                        Publish listing
                    </Button>
                </ScrollView>
            </KeyboardAvoidingView>
        </MarketScreen>
    );
}
