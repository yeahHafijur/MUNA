import { useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchAccountJSON } from '../utils/accountWorkspace';

function usePages(id, category, q, enabled, popular = false) {
    return useInfiniteQuery({
        queryKey: ['products', id, 'catalogue', category, q, popular],
        enabled,
        initialPageParam: '',
        queryFn: async ({ pageParam, signal }) => {
            const params = { paginated: 'true', category, q, popular: String(popular), ...(pageParam && { cursor: pageParam }) };
            const data = await fetchAccountJSON('/api/products/' + id + '?' + new URLSearchParams(params), { signal });
            // During a staggered rollout an older server returns an unpaged array.
            if (Array.isArray(data)) {
                const counts = new Map();
                const items = data.filter(item => {
                    const label = (typeof item.category === 'string' ? item.category : item.category?.name) || 'General';
                    counts.set(label, (counts.get(label) ?? 0) + 1);
                    const term = q.toLowerCase();
                    return (!category || category === label) &&
                        (item.name.toLowerCase().includes(term) || label.toLowerCase().includes(term));
                }).sort((a, b) => Number(b.inStock) - Number(a.inStock));
                return { items, counts: Object.fromEntries(counts), nextCursor: null };
            }
            if (!Array.isArray(data?.items)) throw new Error('Invalid catalogue response');
            return data;
        },
        getNextPageParam: page => page.nextCursor || undefined,
    });
}

export function useCatalogue(id, selected, search, closed) {
    const [term, setTerm] = useState('');
    useEffect(() => {
        const timer = setTimeout(() => setTerm(search.trim()), 180);
        return () => clearTimeout(timer);
    }, [search]);
    const q = search.trim() ? term : '';
    const waiting = q !== search.trim();
    const category = selected && selected !== 'All' ? selected : '';
    const base = usePages(id, '', '', true, true);
    const browsing = selected !== null || !!search;
    const filtered = usePages(id, category, q, browsing && !waiting);
    const result = browsing ? filtered : base;
    const counts = base.data?.pages[0]?.counts ?? {};
    const products = useMemo(() => {
        const seen = new Set();
        const items = result.data?.pages.flatMap(page => page.items) ?? [];
        return items.filter(item => {
            if (seen.has(item._id)) return false;
            seen.add(item._id);
            return true;
        }).map(item => closed ? { ...item, shopIsOpen: false } : item);
    }, [result.data, closed]);
    return {
        counts, total: Object.values(counts).reduce((sum, n) => sum + n, 0),
        products, waiting: waiting || result.isLoading,
        initialLoading: base.isLoading,
        failed: base.isLoadingError || result.isLoadingError,
        retry: () => base.isLoadingError ? base.refetch() : result.refetch(),
        more: result.hasNextPage, loadingMore: result.isFetchingNextPage,
        pageError: result.isFetchNextPageError,
        loadMore: () => { if (!result.isFetching) void result.fetchNextPage(); },
    };
}
