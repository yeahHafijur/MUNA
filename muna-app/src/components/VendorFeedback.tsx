import React, { useState } from 'react';
import { Text, View, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { ChevronDown, MessageSquare, Star } from 'lucide-react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import api from '@/api/api';

type Entry = { rating: number; comment: string; updatedAt: string };
type Props = { shop?: { _id: string; name: string } | null; inbox?: boolean };

function FeedbackForm({ feedback, url, queryKey }: {
    feedback: Entry | null; url: string; queryKey: readonly unknown[];
}) {
    const client = useQueryClient();
    const [rating, rate] = useState(feedback?.rating ?? 0);
    const [comment, edit] = useState(feedback?.comment ?? '');
    const save = useMutation({
        mutationFn: async () => (await api.put(url, { rating, comment })).data,
        onSuccess: data => { client.setQueryData(queryKey, data); },
    });
    return (
        <View className="gap-3">
            <View className="flex-row">
                {[1, 2, 3, 4, 5].map(n => (
                    <TouchableOpacity key={n} accessibilityRole="button"
                        accessibilityLabel={n === 1 ? '1 star' : n + ' stars'}
                        accessibilityState={{ selected: rating === n }}
                        disabled={save.isPending} className="p-2"
                        onPress={() => { rate(n); save.reset(); }}>
                        <Star size={26} color={n <= rating ? '#d97706' : '#94a3b8'}
                            fill={n <= rating ? '#fbbf24' : 'none'} />
                    </TouchableOpacity>
                ))}
            </View>
            <TextInput accessibilityLabel="Comment for vendor" multiline maxLength={500}
                editable={!save.isPending} textAlignVertical="top"
                className="rounded-xl border border-slate-200 p-3 min-h-24 text-slate-900"
                placeholder="How was the service? (optional)" value={comment}
                onChangeText={value => { edit(value); save.reset(); }} />
            <TouchableOpacity disabled={!rating || save.isPending} onPress={() => save.mutate()}
                style={{ opacity: rating && !save.isPending ? 1 : 0.5 }}
                className="rounded-xl bg-emerald-700 py-3">
                <Text className="text-center text-white font-semibold">
                    {save.isPending ? 'Saving…' : feedback ? 'Update feedback' : 'Send feedback'}
                </Text>
            </TouchableOpacity>
            {save.isSuccess && <Text>Feedback saved for this vendor.</Text>}
            {save.isError && <Text>Couldn’t save feedback. Please try again.</Text>}
        </View>
    );
}

function FeedbackBody({ shopId, userId, inbox }: { shopId: string; userId: string; inbox: boolean }) {
    const [page, setPage] = useState(1);
    const url = '/api/shops/' + shopId + '/feedback';
    const queryKey = ['vendor-feedback', userId, shopId, inbox, page];
    const query = useQuery({
        queryKey, staleTime: 0, gcTime: 0, retry: false,
        queryFn: async ({ signal }) => (await api.get(url, { params: { page }, signal })).data,
    });
    if (query.isPending) return <ActivityIndicator />;
    if (query.isError) return <Text onPress={() => query.refetch()}>Couldn’t load feedback. Retry</Text>;
    const { entries, hasMore, eligible, feedback } = query.data;
    if (!inbox) return eligible
        ? <FeedbackForm feedback={feedback} url={url} queryKey={queryKey} />
        : <Text>You can give feedback after your first delivered order from this shop.</Text>;
    return (
        <>
            {!entries.length && <Text>No customer feedback yet.</Text>}
            {entries.map((entry: Entry, i: number) => (
                <View key={i} className="border-t border-slate-100 py-3">
                    <Text className="font-semibold text-amber-700">★ {entry.rating}/5   {new Date(entry.updatedAt).toLocaleDateString()}</Text>
                    <Text className="text-slate-800">{entry.comment}</Text>
                </View>
            ))}
            <View className="flex-row gap-6">
                {page > 1 && <Text className="text-emerald-700 p-2" onPress={() => setPage(page - 1)}>Previous</Text>}
                {hasMore && <Text className="text-emerald-700 p-2" onPress={() => setPage(page + 1)}>Next</Text>}
            </View>
        </>
    );
}

export default function VendorFeedback({ shop, inbox = false }: Props) {
    const { user } = useAuth();
    const [open, toggle] = useState(false);
    if (!shop?._id || (inbox ? user?.role !== 'vendor' : user && user.role !== 'customer')) return null;
    return (
        <View className="mx-4 my-5 rounded-2xl border border-slate-200 bg-white">
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }}
                onPress={() => toggle(!open)} className="flex-row items-center gap-3 p-4">
                <MessageSquare size={21} color="#047857" />
                <View className="flex-1">
                    <Text className="font-bold text-slate-800">{inbox ? 'Customer feedback' : 'Vendor feedback'}</Text>
                    <Text className="text-xs text-slate-500">
                        {inbox ? 'Private ratings and comments' : 'Share your experience privately with ' + shop.name}
                    </Text>
                </View>
                <ChevronDown size={18} color="#475569" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
            </TouchableOpacity>
            {open && <View className="px-4 pb-4">
                {user ? <FeedbackBody key={user._id + shop._id} userId={user._id} shopId={shop._id} inbox={inbox} />
                    : <Text>Sign in to give feedback.</Text>}
            </View>}
        </View>
    );
}
