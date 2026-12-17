import api from './api';

export interface MarketPerson {
    _id: string;
    name: string;
    profilePic?: string;
}
export interface MarketItem {
    _id: string;
    userId: MarketPerson | string;
    title: string;
    price: number;
    description?: string;
    image: string;
    area?: string;
    distanceKm?: number;
    location: { coordinates: [number, number] };
    status: 'active' | 'soldout';
    expiresAt: string;
}
export interface Pagination {
    page: number;
    pages: number;
    limit: number;
    total: number;
}
export interface ItemPage {
    items: MarketItem[];
    pagination: Pagination;
}
export interface ChatRoom {
    _id: string;
    buyerId: MarketPerson | null;
    sellerId: MarketPerson | null;
    itemId: Pick<MarketItem, '_id' | 'title' | 'status' | 'image'> | null;
    listingSnapshot?: { title?: string; image?: string };
    lastMessage: string;
    updatedAt: string;
    unreadCount?: number;
}
export interface MarketMessage {
    _id: string;
    sessionId: string;
    senderId: string;
    text: string;
    createdAt: string;
    isRead: boolean;
    clientMessageId?: string;
}
export interface MessagePage {
    messages: MarketMessage[];
    nextBefore: string | null;
    nextCursor: number | null;
}
export const marketError = (error: unknown) => {
    const value = error as {
        response?: { data?: { message?: string } };
        message?: string;
    };
    return (
        value?.response?.data?.message ||
        value?.message ||
        'Please retry this request'
    );
};
export const marketOwner = (item: MarketItem) =>
    typeof item.userId === 'string' ? item.userId : item.userId?._id;
export const marketState = (item: MarketItem, now = Date.now()) =>
    !Number.isFinite(new Date(item.expiresAt).getTime()) ||
    new Date(item.expiresAt).getTime() <= now
        ? 'expired'
        : item.status;
export const marketPrice = (value: number) => 'Rs ' + Number(value).toFixed(2);
export const marketRetryId = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
export const marketOther = (session: ChatRoom, userId: string) =>
    session.buyerId?._id === userId ? session.sellerId : session.buyerId;
export const marketAPI = {
    nearby: async (
        params: Record<string, string | number>,
        signal?: AbortSignal,
    ) =>
        (
            await api.get<ItemPage>('/api/live-bazar', {
                params: {
                    paginated: true,
                    limit: 20,
                    ...params,
                    maxDistance: params.radius,
                },
                signal,
            })
        ).data,
    mine: async (page: number, signal?: AbortSignal) =>
        (
            await api.get<ItemPage>('/api/live-bazar/me', {
                params: { paginated: true, limit: 20, page },
                signal,
            })
        ).data,
    detail: async (id: string, signal?: AbortSignal) =>
        (await api.get<MarketItem>('/api/live-bazar/' + id, { signal })).data,
    start: async (itemId: string) =>
        (await api.post<{ _id: string }>('/api/chat/sessions', { itemId }))
            .data,
    status: async (id: string, status: MarketItem['status']) =>
        (await api.put('/api/live-bazar/' + id + '/status', { status })).data,
    remove: async (id: string) =>
        (await api.delete('/api/live-bazar/' + id)).data,
    chats: async (page: number, signal?: AbortSignal) =>
        (
            await api.get<{ sessions: ChatRoom[]; pagination: Pagination }>(
                '/api/chat/sessions',
                { params: { paginated: true, page, limit: 20 }, signal },
            )
        ).data,
    chat: async (id: string, signal?: AbortSignal) =>
        (await api.get<ChatRoom>('/api/chat/sessions/' + id, { signal })).data,
    messages: async (
        id: string,
        before?: string | null,
        signal?: AbortSignal,
    ) =>
        (
            await api.get<MessagePage>(`/api/chat/sessions/${id}/messages`, {
                params: { limit: 30, ...(before ? { before } : {}) },
                signal,
            })
        ).data,
    send: async (id: string, text: string, clientMessageId: string) =>
        (
            await api.post<MarketMessage>(`/api/chat/sessions/${id}/messages`, {
                text,
                clientMessageId,
            })
        ).data,
};
