import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import ProductCard from '../components/ProductCard';
import PageHeader from '../components/ui/PageHeader';
import { toast } from 'react-toastify';

/* ─── Icons ─── */
const IconHeart = ({ filled }) => (
    <svg fill={filled ? 'currentColor' : 'none'} viewBox="0 0 24 24" strokeWidth={filled ? 0 : 1.8} stroke="currentColor" className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
    </svg>
);
const IconEmpty = () => (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.2} stroke="currentColor" className="w-16 h-16">
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
    </svg>
);

/* Extract shop id whether the backend returns a string or populated object */
const getShopId = (product) => (
    typeof product.shopId === 'object' && product.shopId !== null ? product.shopId._id : product.shopId
);

const Wishlist = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const [removing, setRemoving] = useState(null);
    const { cartItems, addToCart, overrideAndReplaceCart, updateQuantity } = useCart();
    const [replacePrompt, setReplacePrompt] = useState(null);

    const { data: wishlistData = [], isLoading, isError } = useQuery({
        queryKey: ['wishlist', user?._id],
        queryFn: async ({ signal }) => {
            const res = await fetch('/api/user/wishlist', { credentials: 'include', signal });
            if (!res.ok) throw new Error('Failed to fetch wishlist');
            return res.json();
        },
        enabled: !!user
    });

    const wishlist = Array.isArray(wishlistData) ? wishlistData.filter(Boolean) : [];
    const handleRemove = async (productId, e) => {
        e?.stopPropagation();
        if (!user || removing) return;
        setRemoving(productId);
        try {
            const res = await fetch(`/api/user/wishlist/${productId}`, { method: 'DELETE', credentials: 'include' });
            if (!res.ok) throw new Error('Could not remove this item');
            queryClient.setQueryData(['wishlist', user._id], old => (old || []).filter(item => item?._id !== productId));
            toast.info('Removed from wishlist');
        } catch {
            toast.error('Could not remove this item. Please try again.');
        } finally {
            setRemoving(null);
        }
    };

    const handleAdd = (e, product) => {
        e.stopPropagation();
        if (product.inStock === false || product.shopIsOpen === false) return;
        const shopId = getShopId(product);
        if (!shopId) return;
        const res = addToCart(product, shopId);
        if (res && res.success === false && res.error === 'DIFFERENT_SHOP_ERROR') {
            setReplacePrompt(product);
            return;
        }
        if (navigator.vibrate) navigator.vibrate(50);
        toast.success('Added to cart');
    };

    const cartQty = (productId) => cartItems.find(i => i.productId === productId)?.quantity || 0;

    return (
        <div className="min-h-screen bg-slate-50/70 font-sans pb-10">
            <PageHeader title="Wishlist" subtitle="Items you saved for later" variant="white" onBack={() => navigate('/profile')} />

            {!user ? (
                <div className="p-8 text-center">
                    <button onClick={() => navigate('/login')} className="btn-primary btn-lg">Sign in to view your wishlist</button>
                </div>
            ) : isLoading ? (
                <div className="p-4 sm:p-5 max-w-5xl mx-auto">
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                            <div key={i} className="card overflow-hidden">
                                <div className="aspect-square skeleton-block rounded-none" />
                                <div className="p-3 space-y-2">
                                    <div className="skeleton w-3/4 h-3" />
                                    <div className="skeleton w-1/3 h-3" />
                                    <div className="skeleton w-1/2 h-6" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : isError ? (
                <div className="min-h-[50vh] flex flex-col items-center justify-center p-6 text-center">
                    <p className="text-sm font-semibold text-slate-500 mb-4">We couldn't fetch your saved items.</p>
                    <button onClick={() => navigate(-1)} className="btn-dark btn-md">Go Back</button>
                </div>
            ) : wishlist.length === 0 ? (
                <div className="flex flex-col items-center justify-center mt-24 text-center px-4">
                    <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center shadow-card border border-slate-100 mb-5 text-rose-300">
                        <IconEmpty />
                    </div>
                    <h2 className="text-lg font-black text-slate-900 mb-2 tracking-tight">No items saved yet</h2>
                    <p className="text-sm text-slate-500 mb-6 max-w-xs leading-relaxed">
                        Tap the heart on any product to keep it here for later.
                    </p>
                    <button onClick={() => navigate('/')} className="btn-primary btn-lg">
                        Continue Shopping
                    </button>
                </div>
            ) : (
                <div className="p-4 sm:p-5 max-w-5xl mx-auto">
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                        {wishlist.map(product => {
                            const qty = cartQty(product._id);
                            const shopId = getShopId(product);
                            return (
                                <ProductCard key={product._id} product={product} quantity={qty}
                                    onClick={() => shopId && navigate(`/shop/${shopId}/product/${product._id}`)}
                                    onAddClick={(event) => handleAdd(event, product)}
                                    onIncrement={() => updateQuantity(product._id, qty + 1)}
                                    onDecrement={() => updateQuantity(product._id, qty - 1)}>
                                    {/* Heart — remove from wishlist */}
                                    <button
                                        onClick={(e) => handleRemove(product._id, e)}
                                        className="absolute top-2 right-2 z-20 w-8 h-8 bg-white/90 backdrop-blur-sm rounded-full shadow-sm flex items-center justify-center text-rose-500 active:scale-90 transition-transform"
                                        aria-label="Remove from wishlist"
                                        disabled={!!removing}
                                    >
                                        <IconHeart filled />
                                    </button>

                                </ProductCard>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── Replace cart modal ── */}
            {replacePrompt && (
                <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center px-4 pt-4 pb-[80px]">
                    <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl">
                        <div className="w-16 h-16 bg-brand-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <span className="text-3xl">🛒</span>
                        </div>
                        <h3 className="text-xl font-black text-center text-slate-900 mb-2">Replace cart items?</h3>
                        <p className="text-sm text-center text-slate-500 font-medium mb-6 leading-relaxed">
                            Your cart contains items from another shop. Replace it with this item?
                        </p>
                        <div className="flex gap-3">
                            <button onClick={() => setReplacePrompt(null)} className="flex-1 py-3.5 rounded-xl font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors">
                                No, thanks
                            </button>
                            <button
                                onClick={() => {
                                    const shopId = getShopId(replacePrompt);
                                    if (shopId) overrideAndReplaceCart(replacePrompt, shopId);
                                    setReplacePrompt(null);
                                    if (navigator.vibrate) navigator.vibrate(50);
                                }}
                                className="flex-1 py-3.5 rounded-xl font-bold text-white bg-brand-500 hover:bg-brand-600 shadow-md transition-all"
                            >
                                Replace
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Wishlist;
