import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowLeft,
    Search as SearchIcon,
    X,
    Store,
    Package,
    ShoppingBag,
    ChevronRight,
    ChevronLeft,
    RefreshCw,
    Plus,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import Modal from '../components/ui/Modal';
import QuantityControl from '../components/shopping/QuantityControl';
import { shopIdOf } from '../utils/cartState';
import {
    money,
    categoryLabel,
    searchPage,
    searchParams as updateParams,
} from '../utils/shopping';
import { fetchAccountJSON as fetchJSON } from '../utils/accountWorkspace';
import { optimizeImage } from '../utils/imageUtils';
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
            350,
        );
        return () => clearTimeout(timer);
    }, [draft, committed, params, setParams]);
    const request = new URLSearchParams({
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
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder="Search products or stores"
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
                </form>
            </header>
            {!hasQuery ? (
                <div className="shopping-search-initial">
                    <h1>Search MUNA</h1>
                    <h2>Quick searches</h2>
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
                                    <h2>Stores</h2>
                                    {!data?.shops?.length ? (
                                        <p className="shopping-muted">
                                            No matching stores
                                        </p>
                                    ) : (
                                        <div className="shopping-stores">
                                            {data.shops.map((shop) => (
                                                <Link
                                                    className="shopping-store"
                                                    to={'/shop/' + shop._id}
                                                    key={shop._id}
                                                >
                                                    {shop.image ? (
                                                        <img
                                                            src={optimizeImage(
                                                                shop.image,
                                                                160,
                                                            )}
                                                            alt=""
                                                            loading="lazy"
                                                        />
                                                    ) : (
                                                        <span className="shopping-store-placeholder">
                                                            <Store size={24} />
                                                        </span>
                                                    )}
                                                    <div>
                                                        <h3>{shop.name}</h3>
                                                        <p>{shop.address}</p>
                                                        <span
                                                            className={
                                                                shop.isOpen
                                                                    ? 'shopping-open'
                                                                    : 'shopping-muted'
                                                            }
                                                        >
                                                            {shop.isOpen
                                                                ? 'Open'
                                                                : 'Closed'}
                                                        </span>
                                                    </div>
                                                    <ChevronRight size={18} />
                                                </Link>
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
                                    <h2>Products</h2>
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
                                                const unavailable =
                                                    product.shopIsOpen ===
                                                        false ||
                                                    product.inStock === false;
                                                return (
                                                    <article
                                                        className="shopping-product"
                                                        key={product._id}
                                                    >
                                                        <Link
                                                            className="shopping-product-link"
                                                            to={
                                                                '/shop/' +
                                                                shopId +
                                                                '/product/' +
                                                                product._id
                                                            }
                                                        >
                                                            {product.image ? (
                                                                <img
                                                                    src={optimizeImage(
                                                                        product.image,
                                                                        360,
                                                                    )}
                                                                    alt={
                                                                        product.name
                                                                    }
                                                                    loading="lazy"
                                                                    decoding="async"
                                                                />
                                                            ) : (
                                                                <span className="shopping-product-placeholder">
                                                                    <Package
                                                                        size={
                                                                            36
                                                                        }
                                                                    />
                                                                </span>
                                                            )}
                                                            <h3>
                                                                {product.name}
                                                            </h3>
                                                            <p>
                                                                {product.quantity ||
                                                                    categoryLabel(
                                                                        product.category,
                                                                    )}
                                                            </p>
                                                        </Link>
                                                        <Link
                                                            className="shopping-seller"
                                                            to={
                                                                '/shop/' +
                                                                shopId
                                                            }
                                                        >
                                                            {product.shopName ||
                                                                'View store'}
                                                        </Link>
                                                        <div className="shopping-product-buy">
                                                            <strong>
                                                                {money(
                                                                    product.price,
                                                                )}
                                                            </strong>
                                                            {item ? (
                                                                <QuantityControl
                                                                    name={
                                                                        product.name
                                                                    }
                                                                    quantity={
                                                                        item.quantity
                                                                    }
                                                                    unavailable={
                                                                        unavailable
                                                                    }
                                                                    onChange={(
                                                                        value,
                                                                    ) =>
                                                                        updateQuantity(
                                                                            product._id,
                                                                            value,
                                                                        )
                                                                    }
                                                                />
                                                            ) : (
                                                                <button
                                                                    className="shopping-add"
                                                                    disabled={
                                                                        unavailable
                                                                    }
                                                                    aria-label={
                                                                        'Add ' +
                                                                        product.name
                                                                    }
                                                                    onClick={() =>
                                                                        add(
                                                                            product,
                                                                        )
                                                                    }
                                                                >
                                                                    <Plus
                                                                        size={
                                                                            15
                                                                        }
                                                                    />
                                                                    Add
                                                                </button>
                                                            )}
                                                        </div>
                                                        {unavailable && (
                                                            <span className="shopping-unavailable">
                                                                {product.shopIsOpen ===
                                                                false
                                                                    ? 'Store closed'
                                                                    : 'Out of stock'}
                                                            </span>
                                                        )}
                                                    </article>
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
                                        <h2>No results found</h2>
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
                    <strong>View cart</strong>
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
