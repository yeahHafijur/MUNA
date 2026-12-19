import { QueryClient } from '@tanstack/react-query';
import { get, set, del } from 'idb-keyval';

export const queryClient = new QueryClient({ defaultOptions: { queries: {
    staleTime: 2 * 60 * 1000, gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false, retry: 1,
} } });

const publicKeys = new Set(['shops', 'products', 'product', 'shop', 'shop-categories', 'categories', 'banners', 'featured-products']);
export const shouldPersistQuery = query => query.state.status === 'success' &&
    publicKeys.has(query.queryKey[0]) &&
    // A query key with a delivery pin should never enter the shared public cache.
    !(['shops', 'featured-products'].includes(query.queryKey[0]) && Number.isFinite(query.queryKey[1])) &&
    // Keep typed searches and multi-page catalogues out of the persistent cache.
    query.queryKey[2] !== 'catalogue';
const cacheKey = 'muna-public-cache-v1';
export const publicPersister = {
    persistClient: async client => { try { await set(cacheKey, client); } catch { /* Storage can be unavailable in private browsing. */ } },
    restoreClient: async () => {
        // Remove the legacy cache, which could contain addresses and delivery PINs.
        try {
            await del('react-query-cache');
            return await get(cacheKey);
        } catch { return undefined; }
    },
    removeClient: async () => { try { await del(cacheKey); } catch { /* No persistent cache to remove. */ } },
};

export const clearSessionQueries = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    try { await del('react-query-cache'); } catch { /* Query memory is already cleared. */ }
};
