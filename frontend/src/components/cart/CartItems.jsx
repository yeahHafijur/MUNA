import { usePreferences } from '../../hooks/usePreferences';
import { Link } from 'react-router-dom';
import { Trash2, Plus, ShoppingBag } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import QuantityControl from '../shopping/QuantityControl';
import { money } from '../../utils/shopping';
import { optimizeImage } from '../../utils/imageUtils';

export default function CartItems({
    verified,
    onClearConfirm,
    busy,
    refreshing,
}) {
    const { cartItems, cartShopId, updateQuantity, removeFromCart } = useCart();
    const verifiedMap = new Map(
        (verified || []).map((item) => [item.productId, item]),
    );
    const { t } = usePreferences();
    return (
        <section className="checkout-section">
            <div className="checkout-section-heading">
                <h2>
                    <span><ShoppingBag size={17} /></span>{t('Your items')} <small>({cartItems.reduce((sum, item) => sum + item.quantity, 0)})</small>
                </h2>
                <button
                    type="button"
                    className="cart-clear"
                    title="Clear cart"
                    aria-label="Clear cart"
                    disabled={busy}
                    onClick={onClearConfirm}
                >
                    {t('Clear cart')}
                </button>
            </div>
            {cartItems.map((item) => {
                const checked = verifiedMap.get(item.productId),
                    price = checked?.price,
                    image = checked?.image || item.image;
                return (
                    <article className="checkout-item" key={item.productId}>
                        {image && (
                            <img src={optimizeImage(image, 150)} alt="" />
                        )}
                        <div className="checkout-item-info">
                            <h3>{checked?.name || item.name}</h3>
                            <p>
                                {checked?.available === false
                                    ? 'Unavailable · remove to continue'
                                    : refreshing
                                      ? 'Checking price and stock...'
                                      : price != null
                                        ? money(price) + ' each'
                                        : 'Price not verified'}
                            </p>
                            {price != null &&
                                Math.round(price * 100) !==
                                    Math.round(item.price * 100) && (
                                    <p className="shopping-open">
                                        Price updated from {money(item.price)}
                                    </p>
                                )}
                        </div>
                        <div className="checkout-item-controls">
                            <strong>
                                {price != null && !refreshing
                                    ? money(price * item.quantity)
                                    : '—'}
                            </strong>
                            <div>
                                <QuantityControl
                                    name={item.name}
                                    quantity={item.quantity}
                                    disabled={busy}
                                    unavailable={checked?.available === false}
                                    onChange={(quantity) =>
                                        updateQuantity(item.productId, quantity)
                                    }
                                />
                                <button
                                    type="button"
                                    className="shopping-icon"
                                    aria-label={'Remove ' + item.name}
                                    title={'Remove ' + item.name}
                                    disabled={busy}
                                    onClick={() =>
                                        removeFromCart(item.productId)
                                    }
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>
                    </article>
                );
            })}
            <Link
                className="cart-more"
                to={'/shop/' + cartShopId}
                aria-disabled={busy}
                onClick={(event) => {
                    if (busy) event.preventDefault();
                }}
            >
                <Plus size={16} />
                {t('Add more items')}
            </Link>
        </section>
    );
}
