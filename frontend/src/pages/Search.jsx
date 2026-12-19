import VoiceButton from '../components/VoiceButton';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { usePreferences } from '../hooks/usePreferences';
import LocationPickerModal from '../components/home/LocationPickerModal';
import { useDestination } from '../hooks/useDestination';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowLeft,
    Search as SearchIcon,
    X,
    ShoppingBag,
    ChevronRight,
    ChevronLeft,
    RefreshCw,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import Modal from '../components/ui/Modal';
import ProductCard from '../components/ProductCard';
import { shopIdOf } from '../utils/cartState';
import {
    money,
    searchPage,
    searchParams as updateParams,
} from '../utils/shopping';
import { fetchAccountJSON as fetchJSON } from '../utils/accountWorkspace';
import ShopCard from '../components/ShopCard';
import '../components/shopping/shopping.css';

function Pager({ value, onPage, label, busy }) {
    if (!value?.total || value.pages <= 1) return null;
    return (
        <div className="shopping-pager">
            <span>
                {value.page} / {value.pages}
            </span>
            <div>
                <button
                    className="shopping-icon"
                    aria-label={'Previous ' + label}
                    title="Previous page"
                    disabled={busy || value.page <= 1}
                    onClick={() => onPage(value.page - 1)}
                >
                    <ChevronLeft size={18} />
                </button>
                <button
                    className="shopping-icon"
                    aria-label={'Next ' + label}
                    title="Next page"
                    disabled={busy || value.page >= value.pages}
                    onClick={() => onPage(value.page + 1)}
                >
                    <ChevronRight size={18} />
                </button>
            </div>
        </div>
    );
}
export default function Search() {
    const { t } = usePreferences();
    const [params, setParams] = useSearchParams();
    const committed = (params.get('q') || '').slice(0, 100),
        page = searchPage(params.get('page')),
        shopPage = searchPage(params.get('shopPage'));
    const view = ['products', 'shops'].includes(params.get('view'))
            ? params.get('view')
            : 'all',
        available = params.get('available') === 'true';
    const [edit, setEdit] = useState({ committed, text: committed }),
        [replacePrompt, setReplacePrompt] = useState(null);
    if (edit.committed !== committed) setEdit({ committed, text: committed });
    const draft = edit.committed === committed ? edit.text : committed;
    const setDraft = (text) => setEdit({ committed, text });
    const input = useRef(null),
        {
            cartItems,
            cartShopId,
            addToCart,
            updateQuantity,
            overrideAndReplaceCart,
            getTotal,
        } = useCart();
    useEffect(() => {
        if (draft.trim() === committed) return;
        const timer = setTimeout(
            () =>
                setParams(updateParams(params, { q: draft.trim() }), {
                    replace: true,
                }),
            180,
        );
        return () => clearTimeout(timer);
    }, [draft, committed, params, setParams]);
    const [showPicker, setShowPicker] = useState(false);
    const { destination } = useDestination();
    const request = new URLSearchParams({
        ...(destination ? { lat: destination.lat, lng: destination.lng } : {}),
        q: committed,
        page,
        shopPage,
        available,
    });
    const results = useQuery({
        queryKey: ['search', request.toString()],
        queryFn: ({ signal }) =>
            fetchJSON('/api/search?' + request, { signal }),
        enabled: !!committed,
        staleTime: 15000,
        refetchOnWindowFocus: true,
    });
    const pending = draft.trim() !== committed || results.isPending,
        hasQuery = !!draft.trim();
    const data = results.data,
        count = cartItems.reduce((n, row) => n + row.quantity, 0);
    const change = (changes) => setParams(updateParams(params, changes));
    const voice = useVoiceSearch(q => {
        setDraft(q);
        input.current?.blur();
    });
    const goPage = (key, value) => {
        const next = new URLSearchParams(params);
        next.set(key, value);
        setParams(next);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const add = (product) => {
        const result = addToCart(product, shopIdOf(product.shopId));
        if (result.error === 'DIFFERENT_SHOP_ERROR') setReplacePrompt(product);
    };
    const clear = () => {
        voice.cancel();
        setDraft('');
        change({ q: '' });
        input.current?.focus();
    };
    return (
        <div className="shopping-search">
            <header className="shopping-search-header">
                <Link
                    className="shopping-icon"
                    to="/"
                    aria-label="Back to home"
                    title="Back to home"
                >
                    <ArrowLeft size={20} />
                </Link>
                <form
                    role="search"
                    onSubmit={(event) => {
                        event.preventDefault();
                        change({ q: draft.trim() });
                        input.current?.blur();
                    }}
                >
                    <SearchIcon size={19} />
                    <input
                        ref={input}
                        aria-label="Search MUNA"
                        type="search"
                        autoComplete="off"
                        maxLength={100}
                        value={draft}
                        onChange={(event) => { voice.cancel(); setDraft(event.target.value); }}
                        placeholder={t('Search products, shops…')}
                    />
                    {draft && (
                        <button
                            type="button"
                            className="shopping-icon"
                            onClick={clear}
                            title="Clear search"
                            aria-label="Clear search"
                        >
                            <X size={17} />
                        </button>
                    )}
                    <VoiceButton voice={voice} />
                </form>
            </header>
            {voice.status && <p role="status" className="px-5 py-2 text-sm text-emerald-900 bg-emerald-50 break-words">{voice.status}</p>}
            <button type="button" onClick={() => setShowPicker(true)}
                className="w-full text-left text-sm text-amber-900 bg-amber-50 px-5 py-3 font-semibold truncate">
                Deliver to · {destination?.label || 'Choose location'} ▾
            </button>
            <LocationPickerModal visible={showPicker} onClose={(changed) => {
                setShowPicker(false);
                if (changed) {
                    const next = new URLSearchParams(params);
                    next.delete('page');
                    next.delete('shopPage');
                    setParams(next, { replace: true });
                }
            }} />
            {!hasQuery ? (
                <div className="shopping-search-initial">
                    <h1>{t('Search')}</h1>
                    <h2>{t('Quick searches')}</h2>
                    <div className="shopping-suggestions">
                        {[
                            'Milk',
                            'Bread',
                            'Atta',
                            'Dal',
                            'Rice',
                            'Eggs',
                            'Snacks',
                            'Cleaning',
                        ].map((term) => (
                            <button
                                key={term}
                                onClick={() => {
                                    setDraft(term);
                                    change({ q: term });
                                }}
                            >
                                {term}
                                <ChevronRight size={14} />
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <>
                    <div className="shopping-search-filters">
                        <div
                            className="shopping-segments"
                            role="tablist"
                            aria-label="Search results"
                        >
                            {[
                                ['all', 'All'],
                                ['products', 'Products'],
                                ['shops', 'Stores'],
                            ].map(([key, label]) => (
                                <button
                                    role="tab"
                                    aria-selected={view === key}
                                    key={key}
                                    className={view === key ? 'active' : ''}
                                    onClick={() => change({ view: key })}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <label className="shopping-checkbox">
                            <input
                                type="checkbox"
                                checked={available}
                                onChange={(event) =>
                                    change({ available: event.target.checked })
                                }
                            />
                            Available now
                        </label>
                    </div>
                    {pending ? (
                        <div className="shopping-result-loading" role="status">
                            <RefreshCw className="shopping-spin" size={19} />
                            Searching...
                        </div>
                    ) : results.isError ? (
                        <div className="shopping-state" role="alert">
                            <p>{results.error.message}</p>
                            <button
                                className="shopping-button"
                                onClick={() => results.refetch()}
                            >
                                <RefreshCw size={16} />
                                Retry search
                            </button>
                        </div>
                    ) : (
                        <>
                            <p
                                className="shopping-result-count"
                                aria-live="polite"
                            >
                                {data?.pagination?.products?.total ??
                                    data?.products?.length ??
                                    0}{' '}
                                products ·{' '}
                                {data?.pagination?.shops?.total ??
                                    data?.shops?.length ??
                                    0}{' '}
                                stores
                                {results.isFetching ? ' · Updating...' : ''}
                            </p>
                            {view !== 'products' && (
                                <section className="shopping-results">
                                    <h2>{t('Stores')}</h2>
                                    {!data?.shops?.length ? (
                                        <p className="shopping-muted">
                                            No matching stores
                                        </p>
                                    ) : (
                                        <div className="shopping-stores">
                                            {data.shops.map((shop) => (
                                                <ShopCard shop={shop} key={shop._id} />
                                            ))}
                                        </div>
                                    )}
                                    <Pager
                                        value={data?.pagination?.shops}
                                        label="stores"
                                        busy={results.isFetching}
                                        onPage={(value) =>
                                            goPage('shopPage', value)
                                        }
                                    />
                                </section>
                            )}
                            {view !== 'shops' && (
                                <section className="shopping-results">
                                    <h2>{t('Products')}</h2>
                                    {!data?.products?.length ? (
                                        <p className="shopping-muted">
                                            No matching products
                                        </p>
                                    ) : (
                                        <div className="shopping-products">
                                            {data.products.map((product) => {
                                                const shopId = shopIdOf(
                                                        product.shopId,
                                                    ),
                                                    item =
                                                        cartShopId === shopId
                                                            ? cartItems.find(
                                                                  (row) =>
                                                                      row.productId ===
                                                                      product._id,
                                                              )
                                                            : null;
                                                return (
                                                    <ProductCard key={product._id} product={product}
                                                        productUrl={`/shop/${shopId}/product/${product._id}`}
                                                        shopUrl={`/shop/${shopId}`}
                                                        quantity={item?.quantity}
                                                        onAddClick={() => add(product)}
                                                        onIncrement={() => updateQuantity(product._id, item.quantity + 1)}
                                                        onDecrement={() => updateQuantity(product._id, item.quantity - 1)}
                                                    />
                                                );
                                            })}
                                        </div>
                                    )}
                                    <Pager
                                        value={data?.pagination?.products}
                                        label="products"
                                        busy={results.isFetching}
                                        onPage={(value) =>
                                            goPage('page', value)
                                        }
                                    />
                                </section>
                            )}
                            {!data?.shops?.length &&
                                !data?.products?.length && (
                                    <div className="shopping-state">
                                        <SearchIcon size={28} />
                                        <h2>{t('No results found')}</h2>
                                        <p>“{committed}”</p>
                                        <button
                                            className="shopping-button"
                                            onClick={clear}
                                        >
                                            Clear search
                                        </button>
                                    </div>
                                )}
                        </>
                    )}
                </>
            )}
            {!!count && (
                <Link className="shopping-cart-link" to="/cart">
                    <ShoppingBag size={18} />
                    <span>
                        {count} {count === 1 ? 'item' : 'items'} ·{' '}
                        {money(getTotal())}
                    </span>
                    <strong>{t('View cart')}</strong>
                    <ChevronRight size={17} />
                </Link>
            )}
            <Modal
                isOpen={!!replacePrompt}
                onClose={() => setReplacePrompt(null)}
                title="Start a new cart?"
            >
                <div className="shopping-dialog">
                    <p>
                        Your current cart is from another store. Replace it with{' '}
                        {replacePrompt?.name} from{' '}
                        {replacePrompt?.shopName || 'this store'}?
                    </p>
                    <div className="shopping-actions">
                        <button
                            className="shopping-button"
                            onClick={() => setReplacePrompt(null)}
                        >
                            Keep current cart
                        </button>
                        <button
                            className="shopping-button primary"
                            onClick={() => {
                                const result = overrideAndReplaceCart(
                                    replacePrompt,
                                    shopIdOf(replacePrompt.shopId),
                                );
                                if (result.success) setReplacePrompt(null);
                            }}
                        >
                            Replace cart
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
