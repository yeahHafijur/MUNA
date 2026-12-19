import { usePreferences } from '../hooks/usePreferences';
import { useDestination } from '../hooks/useDestination';
import LocationPickerModal from '../components/home/LocationPickerModal';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, RefreshCw, ShoppingBag, Users, MessageSquare, ChevronDown } from 'lucide-react';
import { toast } from 'react-toastify';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import CartItems from '../components/cart/CartItems';
import CartLocation from '../components/cart/CartLocation';
import CartSummary, { CartNotices } from '../components/cart/CartSummary';
import Modal from '../components/ui/Modal';
import {
    accountGPS,
    addressCoordinates,
    fetchAccountJSON as fetchJSON,
    newLocationId,
} from '../utils/accountWorkspace';
import { money } from '../utils/shopping';
import '../components/shopping/shopping.css';
import './Cart.css';

function CartFrame({ children, shopId, shopName, delivery, onBack, locked }) {
    const { t } = usePreferences();
    return (
        <div className="checkout">
            <header className="checkout-header">
                {delivery ? (
                    <button type="button" className="shopping-icon" aria-label="Back to items"
                        disabled={locked} onClick={onBack}>
                        <ArrowLeft size={20} />
                    </button>
                ) : (
                    <Link className="shopping-icon" to={shopId ? '/shop/' + shopId : '/'} aria-label="Back to store">
                        <ArrowLeft size={20} />
                    </Link>
                )}
                <div>
                    <h1>{delivery ? t('Delivery & payment') : t('Your cart')}</h1>
                    <p>{shopName || 'MUNA'}</p>
                </div>
                {shopId && <span className="cart-step">{t(delivery ? 'Step 2 of 2' : 'Step 1 of 2')}</span>}
            </header>
            {children}
        </div>
    );
}
export default function Cart() {
    const { t } = usePreferences();
    const { cartItems, cartShopId } = useCart(),
        { user } = useAuth();
    if (!cartItems.length)
        return (
            <CartFrame>
                <div className="checkout-empty">
                    <ShoppingBag size={44} color="#bf8b12" />
                    <h2>{t('Your cart is empty')}</h2>
                    <p>Find something from your local stores.</p>
                    <Link className="shopping-button primary" to="/search">
                    {t('Find products')}
                        <ArrowRight size={16} />
                    </Link>
                    <Link className="shopping-button" to="/">
                    {t('Browse stores')}
                    </Link>
                </div>
            </CartFrame>
        );
    return <Checkout key={(user?._id || 'guest') + cartShopId} />;
}
function Checkout() {
    const { t } = usePreferences();
    const { cartItems, cartShopId, cartRevision, clearCart } = useCart();
    const {
            user,
            updateUser,
            isCurrentAccount,
            sessionStatus,
            refreshSession,
        } = useAuth(),
        client = useQueryClient(),
        navigate = useNavigate();
    const pendingKey = ['pending-checkout', user?._id, cartShopId];
    const [initialAttempt] = useState(() => client.getQueryData(pendingKey));
    const { destination, choose } = useDestination();
    const [picker, setPicker] = useState(false);
    const point = initialAttempt ? { ...initialAttempt.body.deliveryLocation, label: 'Selected delivery location' } : destination;
    const [other, setOther] = useState(!!initialAttempt?.body.recipient);
    const [recipient, setRecipient] = useState(initialAttempt?.body.recipient || { name: '', phone: '' });
    const [addressEdit, editAddress] = useState(null);
    const addressKey = JSON.stringify([point?.lat, point?.lng, point?.address, point?.savedId]);
    const address = addressEdit?.key === addressKey ? addressEdit.text : point?.address || '';
    const setAddress = text => editAddress({ key: addressKey, text });
    const [instructions, setInstructions] = useState(
            initialAttempt?.body.instructions || '',
        ),
        [phone, setPhone] = useState(initialAttempt?.body.customerPhone || '');
    const [locating, setLocating] = useState(false),
        [locationError, setLocationError] = useState(''),
        [loading, setLoading] = useState(false),
        [error, setError] = useState('');
    const [uncertain, setUncertain] = useState(!!initialAttempt),
        [showClear, setShowClear] = useState(false),
        [showSavePrompt, setShowSavePrompt] = useState(false),
        [locationName, setLocationName] = useState('Home'),
        [savingLocation, setSavingLocation] = useState(false);
    const location = useLocation();
    const delivery = loading || uncertain || location.state?.delivery === true;
    const backToItems = () => {
        if (location.state?.fromItems) navigate(-1);
        else navigate('/cart', { replace: true });
    };
    const gpsRequest = useRef(null),
        orderRequest = useRef(initialAttempt),
        submitLock = useRef(false),
        saveLock = useRef(false),
        locationRetry = useRef(null);
    const itemsKey = JSON.stringify(
        cartItems.map(({ productId, quantity }) => ({ productId, quantity })),
    );
    const [requestedItems, setRequestedItems] = useState(itemsKey);
    useEffect(() => {
        const timer = setTimeout(() => setRequestedItems(itemsKey), 200);
        return () => clearTimeout(timer);
    }, [itemsKey]);
    useEffect(() => () => gpsRequest.current?.abort(), []);
    const preview = useQuery({
        queryKey: [
            'cart-preview',
            cartShopId,
            requestedItems,
            point?.lat,
            point?.lng,
        ],
        queryFn: ({ signal }) =>
            fetchJSON('/api/orders/preview', {
                method: 'POST',
                signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    shopId: cartShopId,
                    items: JSON.parse(requestedItems),
                    ...(point
                        ? {
                              deliveryLocation: {
                                  lat: point.lat,
                                  lng: point.lng,
                              },
                          }
                        : {}),
                }),
            }),
        enabled: !loading && !uncertain,
        staleTime: 15000,
        refetchOnWindowFocus: true,
        refetchInterval: 60000,
        refetchIntervalInBackground: false,
        retry: 1,
    });
    const quote = preview.data,
        refreshing = preview.isFetching || requestedItems !== itemsKey,
        locked = loading || uncertain;
    const authenticated = !!user && sessionStatus === 'authenticated',
        eligibleRole = user && ['customer', 'vendor'].includes(user.role);
    const recipientReady = !other || (recipient.name.trim() && /^[6-9]\d{9}$/.test(recipient.phone));
    const phoneReady = user?.phone || /^\d{10}$/.test(phone);
    const canOrder =
        delivery && authenticated &&
        eligibleRole &&
        (uncertain ||
            (quote?.canCheckout &&
                !refreshing &&
                !preview.isError &&
                !locating &&
                !savingLocation &&
                recipientReady && phoneReady));
    const selectPoint = (value) => {
        gpsRequest.current?.abort();
        setLocating(false);
        setLocationError('');
        setError('');
        choose(value);
        editAddress(null);
        setShowSavePrompt(!value.savedId);
    };
    const locate = async () => {
        if (locked || savingLocation) return;
        gpsRequest.current?.abort();
        const controller = new AbortController();
        gpsRequest.current = controller;
        setLocating(true);
        setLocationError('');
        try {
            const next = await accountGPS(controller.signal);
            selectPoint({ ...next, label: 'Current GPS location' });
        } catch (error) {
            if (error.name !== 'AbortError') setLocationError(error.message);
        } finally {
            if (!controller.signal.aborted) setLocating(false);
        }
    };
    const chooseSaved = (saved) => {
        const coordinates = addressCoordinates(saved.lat, saved.lng);
        if (!coordinates) {
            setLocationError('This saved address needs a valid location pin');
            return;
        }
        selectPoint({ ...coordinates, savedId: saved._id, label: saved.name, address: saved.address || '' });
    };
    const saveLocation = async () => {
        if (!point || !locationName.trim() || !user || saveLock.current) return;
        saveLock.current = true;
        setSavingLocation(true);
        setLocationError('');
        const signature = JSON.stringify({
            name: locationName.trim(),
            lat: point.lat,
            lng: point.lng,
            address: address.trim(),
        });
        if (locationRetry.current?.signature !== signature)
            locationRetry.current = { signature, id: newLocationId() };
        try {
            const data = await fetchJSON('/api/auth/save-location', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...JSON.parse(signature),
                    locationId: locationRetry.current.id,
                }),
            });
            if (!isCurrentAccount(user._id)) return;
            updateUser({
                _id: user._id,
                savedLocations: data.savedLocations,
                locationsVersion: data.locationsVersion ?? 0,
            });
            choose({ lat: point.lat, lng: point.lng, savedId: locationRetry.current.id,
                label: locationName.trim(), address: address.trim() });
            editAddress(null);
            setShowSavePrompt(false);
            toast.success('Location saved');
        } catch (error) {
            setLocationError(error.message);
        } finally {
            saveLock.current = false;
            setSavingLocation(false);
        }
    };
    const placeOrder = async (event) => {
        event.preventDefault();
        if (submitLock.current || !canOrder) return;
        submitLock.current = true;
        setLoading(true);
        setError('');
        if (!uncertain) {
            const body = {
                shopId: cartShopId,
                items: cartItems.map(({ productId, quantity }) => ({
                    productId,
                    quantity,
                })),
                expectedTotal: quote.total,
                deliveryLocation: {
                    lat: point.lat,
                    lng: point.lng,
                    address: address.trim() || point.label || 'GPS location',
                },
                instructions: instructions.trim(),
                customerPhone: user.phone || phone,
                ...(other ? { recipient: { ...recipient, name: recipient.name.trim() } } : {}),
            };
            orderRequest.current = {
                key: crypto.randomUUID(),
                body,
                revision: cartRevision,
            };
            client.setQueryData(pendingKey, orderRequest.current);
        }
        const attempt = orderRequest.current;
        try {
            await fetchJSON('/api/orders', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Idempotency-Key': attempt.key,
                },
                body: JSON.stringify(attempt.body),
            });
            if (!isCurrentAccount(user._id)) return;
            client.removeQueries({ queryKey: pendingKey, exact: true });
            clearCart(attempt.revision);
            if (!user.phone)
                updateUser({
                    _id: user._id,
                    phone: attempt.body.customerPhone,
                });
            client.invalidateQueries({ queryKey: ['customer-orders'] });
            toast.success('Order placed');
            navigate('/profile/orders');
        } catch (error) {
            if (!isCurrentAccount(user._id)) return;
            const unknown = !error.status || error.status >= 500;
            setUncertain(unknown);
            setError(
                unknown
                    ? 'Order confirmation is pending. Retry this request or check My Orders.'
                    : error.message,
            );
            if (!unknown) {
                orderRequest.current = null;
                client.removeQueries({ queryKey: pendingKey, exact: true });
                void preview.refetch();
            }
            if (error.status === 401) refreshSession();
        } finally {
            submitLock.current = false;
            setLoading(false);
        }
    };
    return (
        <CartFrame shopId={cartShopId} shopName={quote?.shop?.name} delivery={delivery}
            onBack={backToItems} locked={locked || savingLocation || locating}>
            <LocationPickerModal shopId={cartShopId} visible={picker} onClose={() => setPicker(false)} />
            <div className="checkout-scroll" key={delivery ? "delivery" : "items"}>
                <form
                    id="checkout-form"
                    onSubmit={placeOrder}
                    className={delivery ? "checkout-body" : "checkout-body cart-review"}
                >
                    <main className="checkout-main">
                        {preview.isError && (
                            <div className="checkout-note error" role="alert">
                                {preview.error.message}
                                <button
                                    type="button"
                                    disabled={preview.isFetching}
                                    onClick={() => preview.refetch()}
                                >
                                    Refresh cart
                                </button>
                            </div>
                        )}
                        {!delivery ? (
                            <>
                                <CartItems
                                    verified={quote?.items}
                                    refreshing={refreshing}
                                    busy={locked}
                                    onClearConfirm={() => setShowClear(true)}
                                />
                                <CartNotices quote={quote} />
                            </>
                        ) : (
                            <>
                                <CartLocation
                                    user={user}
                                    point={point}
                                    locating={locating}
                                    locationError={locationError}
                                    onGPS={locate}
                                    onMap={() => setPicker(true)}
                                    onSaved={chooseSaved}
                                    busy={locked || savingLocation}
                                    quote={refreshing ? null : quote}
                                    showSavePrompt={showSavePrompt}
                                    setShowSavePrompt={setShowSavePrompt}
                                    locationName={locationName}
                                    setLocationName={setLocationName}
                                    savingLocation={savingLocation}
                                    onSave={saveLocation}
                                >
                                        <label className="checkout-field">
                                        {t('House / landmark (optional)')}
                                            <input
                                                autoComplete="street-address"
                                                maxLength={1000}
                                                value={address}
                                                disabled={locked}
                                                onChange={(event) =>
                                                    setAddress(event.target.value)
                                                }
                                                placeholder="House number, lane or landmark"
                                            />
                                        </label>
                                </CartLocation>
                                <section className="checkout-section">
                                    <h2>
                                        <span><Users size={17} /></span>{t('Who will receive the order?')}
                                    </h2>
                                    <fieldset className="cart-recipient" disabled={locked}>
                                        <legend className="sr-only">{t('Who will receive the order?')}</legend>
                                        <div className="cart-options">
                                            <label><input type="radio" name="recipient" checked={!other} onChange={() => setOther(false)} />{' '}{t('Myself')}</label>
                                            <label><input type="radio" name="recipient" checked={other} onChange={() => setOther(true)} />{' '}{t('Someone else')}</label>
                                        </div>
                                        {other && <>
                                            <label className="checkout-field">{t('Recipient name')}
                                                <input required maxLength={80} autoComplete="off" value={recipient.name}
                                                    onChange={e => setRecipient({ ...recipient, name: e.target.value })} />
                                            </label>
                                            <label className="checkout-field">{t('Recipient mobile number')}
                                                <input required type="tel" autoComplete="off" placeholder="10-digit mobile number" maxLength={10}
                                                    value={recipient.phone} onChange={e => setRecipient({ ...recipient, phone: e.target.value.replace(/\D/g, '') })} />
                                            </label>
                                            <p className="checkout-note">The vendor can call the recipient. Share the delivery OTP with them from My Orders when the order arrives.</p>
                                        </>}
                                    </fieldset>
                                    {user && !user.phone && (
                                        <label className="checkout-field">
                                            {t('Your phone number')}
                                            <input
                                                type="tel"
                                                inputMode="numeric"
                                                autoComplete="tel-national"
                                                maxLength={10}
                                                value={phone}
                                                disabled={locked}
                                                onChange={(event) =>
                                                    setPhone(
                                                        event.target.value.replace(
                                                            /\D/g,
                                                            '',
                                                        ),
                                                    )
                                                }
                                                placeholder="10-digit mobile number"
                                            />
                                        </label>
                                    )}
                                    <details className="cart-note">
                                        <summary><MessageSquare size={16} />
                                            {instructions.trim() ? t('Edit delivery note') : t('Add delivery note')}
                                            <ChevronDown size={16} />
                                        </summary>
                                        <label className="checkout-field">
                                            {t('Delivery instructions (optional)')}
                                            <textarea
                                                maxLength={2000}
                                                rows={2}
                                                value={instructions}
                                                disabled={locked}
                                                onChange={(event) =>
                                                    setInstructions(event.target.value)
                                                }
                                                placeholder="Call when near"
                                            />
                                        </label>
                                    </details>
                                </section>
                                {(error || uncertain) && (
                                    <p className="checkout-note error" role="alert">
                                        {error ||
                                            'A previous order confirmation is pending. Retry or check My Orders.'}
                                        <Link
                                            to="/profile/orders"
                                            style={{
                                                textDecoration: 'underline',
                                                marginLeft: 8,
                                            }}
                                        >
                                            {t('My Orders')}
                                        </Link>
                                    </p>
                                )}
                                {user && !eligibleRole && (
                                    <p className="checkout-note">
                                        Use a customer or vendor account to place
                                        orders.
                                    </p>
                                )}
                                {user && sessionStatus === 'error' && (
                                    <p className="checkout-note error" role="alert">
                                        Could not verify your session.
                                        <button type="button" onClick={refreshSession}>
                                            Retry sign-in check
                                        </button>
                                    </p>
                                )}
                            </>
                        )}
                    </main>
                    {delivery && <CartSummary quote={quote} refreshing={refreshing} />}
                </form>
            </div>
            <footer className="checkout-footer">
                <div>
                    <strong>
                        {refreshing || quote?.subtotal == null
                            ? '—'
                            : money(delivery ? quote.total ?? quote.subtotal : quote.subtotal)}
                    </strong>
                    <p>
                        {refreshing
                            ? 'Updating total...'
                            : !delivery || !point
                              ? t('Items subtotal')
                              : quote?.deliveryError
                                ? 'Check delivery address'
                                : !recipientReady
                                  ? 'Complete recipient details'
                                  : user && !phoneReady
                                    ? 'Enter your phone number'
                                    : quote?.total == null ? t('Items subtotal') : t('Cash on delivery')}
                    </p>
                </div>
                {!delivery ? (
                    <button type="button" className="shopping-button primary"
                        disabled={!quote || refreshing || preview.isError || quote.minimumRemaining > 0 ||
                            quote.shop?.isOpen === false || quote.items?.some(item => item.available === false)}
                        onClick={() => navigate('/cart', { state: { delivery: true, fromItems: true } })}>
                        {t('Continue to delivery')} <ArrowRight size={16} />
                    </button>
                ) : !user ? (
                    <Link
                        className="shopping-button primary"
                        to="/login"
                        state={{ from: '/cart', delivery: true }}
                    >
                        {t('Sign in to order')}
                        <ArrowRight size={16} />
                    </Link>
                ) : (!point || quote?.deliveryError) && !uncertain ? (
                    <button
                        className="shopping-button primary"
                        disabled={locating || loading || savingLocation}
                        onClick={() => setPicker(true)}
                    >
                        {locating
                            ? 'Getting location...'
                            : point ? t('Change address') : t('Choose address')}
                    </button>
                ) : (
                    <button
                        type="submit"
                        form="checkout-form"
                        className="shopping-button primary"
                        disabled={!canOrder || loading}
                    >
                        {loading ? (
                            <>
                                <RefreshCw
                                    size={16}
                                    className="shopping-spin"
                                />
                                Confirming...
                            </>
                        ) : uncertain ? (
                            'Retry order'
                        ) : (
                            t('Place order')
                        )}
                        {!loading && <ArrowRight size={16} />}
                    </button>
                )}
            </footer>
            <Modal
                isOpen={showClear}
                title="Clear your cart?"
                onClose={() => setShowClear(false)}
            >
                <div className="shopping-dialog">
                    <p>Remove all items from this store?</p>
                    <div className="shopping-actions">
                        <button
                            className="shopping-button"
                            onClick={() => setShowClear(false)}
                        >
                            Keep items
                        </button>
                        <button
                            className="shopping-button danger"
                            onClick={() => {
                                clearCart();
                                setShowClear(false);
                            }}
                        >
                            {t('Clear cart')}
                        </button>
                    </div>
                </div>
            </Modal>
        </CartFrame>
    );
}
