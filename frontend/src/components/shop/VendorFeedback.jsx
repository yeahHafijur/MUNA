import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, MessageSquare, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchAccountJSON } from '../../utils/accountWorkspace';

function FeedbackForm({ feedback, url, queryKey }) {
    const client = useQueryClient();
    const [rating, rate] = useState(feedback?.rating ?? 0);
    const [comment, edit] = useState(feedback?.comment ?? '');
    const save = useMutation({
        mutationFn: () => fetchAccountJSON(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rating, comment }),
        }),
        onSuccess: data => client.setQueryData(queryKey, data),
    });

    return (
        <fieldset disabled={save.isPending} className="grid gap-3">
            <div className="flex" aria-label="Rate this vendor" role="group">
                {[1, 2, 3, 4, 5].map(n => (
                    <button type="button" key={n} aria-label={n === 1 ? '1 star' : n + ' stars'}
                        aria-pressed={rating === n} className="p-2"
                        onClick={() => { rate(n); save.reset(); }}>
                        <Star size={24} color={n <= rating ? '#d97706' : '#94a3b8'}
                            fill={n <= rating ? '#fbbf24' : 'none'} />
                    </button>
                ))}
            </div>
            <textarea aria-label="Comment for vendor" rows={3} maxLength={500}
                className="rounded-xl border border-slate-200 p-3 w-full"
                placeholder="How was the service? (optional)" value={comment}
                onChange={e => { edit(e.target.value); save.reset(); }} />
            <button type="button" disabled={!rating || save.isPending} onClick={() => save.mutate()}
                className="rounded-xl bg-emerald-700 text-white font-semibold py-3 disabled:opacity-50">
                {save.isPending ? 'Saving…' : feedback ? 'Update feedback' : 'Send feedback'}
            </button>
            {save.isSuccess && <p role="status">Feedback saved for this vendor.</p>}
            {save.isError && <p role="alert">{save.error.message}</p>}
        </fieldset>
    );
}

function FeedbackBody({ shopId, userId, inbox }) {
    const [page, setPage] = useState(1);
    const url = '/api/shops/' + shopId + '/feedback';
    const queryKey = ['vendor-feedback', userId, shopId, inbox, page];
    const query = useQuery({
        queryKey, staleTime: 0, gcTime: 0, retry: false,
        queryFn: ({ signal }) => fetchAccountJSON(url + '?page=' + page, { signal }),
    });
    if (query.isPending) return <p>Loading feedback…</p>;
    if (query.isError) return <button onClick={() => query.refetch()}>Couldn’t load feedback. Retry</button>;
    const { entries, hasMore, eligible, feedback } = query.data;
    if (!inbox) return eligible
        ? <FeedbackForm feedback={feedback} url={url} queryKey={queryKey} />
        : <p>You can give feedback after your first delivered order from this shop.</p>;
    return (
        <>
            {!entries.length && <p>No customer feedback yet.</p>}
            {entries.map((entry, i) => (
                <article key={i} className="border-t border-slate-100 py-3">
                    <strong className="text-amber-700">★ {entry.rating}/5</strong>
                    <span className="ml-3 text-slate-500">{new Date(entry.updatedAt).toLocaleDateString()}</span>
                    <p className="whitespace-pre-wrap break-words">{entry.comment}</p>
                </article>
            ))}
            <div className="flex gap-6 font-semibold text-emerald-700">
                {page > 1 && <button onClick={() => setPage(page - 1)}>Previous</button>}
                {hasMore && <button onClick={() => setPage(page + 1)}>Next</button>}
            </div>
        </>
    );
}

export default function VendorFeedback({ shop, inbox = false }) {
    const { user } = useAuth();
    const [open, toggle] = useState(false);
    if (!shop?._id || (inbox ? user?.role !== 'vendor' : user && user.role !== 'customer')) return null;
    return (
        <section className="my-5 rounded-2xl border border-slate-200 bg-white text-sm text-slate-800">
            <button type="button" aria-expanded={open} onClick={() => toggle(!open)}
                className="flex items-center gap-3 w-full p-4 text-left">
                <MessageSquare size={21} className="text-emerald-700 shrink-0" />
                <span className="flex-1">
                    <strong>{inbox ? 'Customer feedback' : 'Vendor feedback'}</strong>
                    <span className="block text-xs text-slate-500">
                        {inbox ? 'Private ratings and comments' : 'Share your experience privately with ' + shop.name}
                    </span>
                </span>
                <ChevronDown size={18} className={open ? 'rotate-180' : ''} />
            </button>
            {open && <div className="px-4 pb-4">
                {user ? <FeedbackBody key={user._id + shop._id} userId={user._id} shopId={shop._id} inbox={inbox} />
                    : <Link className="text-emerald-700 underline" to="/login">Sign in to give feedback</Link>}
            </div>}
        </section>
    );
}
