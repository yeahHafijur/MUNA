import { Banknote, Receipt } from 'lucide-react';
import { money } from '../../utils/shopping';
export default function CartSummary({ quote, refreshing }) {
    return (
        <aside className="checkout-aside">
            <h2><span><Receipt size={17} /></span>Order summary</h2>
            <div className="checkout-bill">
                <div>
                    <span>Items total</span>
                    <strong>
                        {refreshing || !quote ? '—' : money(quote.subtotal)}
                    </strong>
                </div>
                <div>
                    <span>Delivery</span>
                    <strong>
                        {refreshing
                            ? '—'
                            : quote?.deliveryFee == null
                              ? quote?.deliveryError ? 'Unavailable' : 'Choose address'
                              : quote.deliveryFee === 0
                                ? 'Free'
                                : money(quote.deliveryFee)}
                    </strong>
                </div>
                <div className="checkout-total">
                    <span>To pay</span>
                    <strong>
                        {refreshing || quote?.total == null
                            ? '—'
                            : money(quote.total)}
                    </strong>
                </div>
            </div>
            <CartNotices quote={quote} />
            <p className="checkout-payment">
                <Banknote size={18} />
                Cash on delivery
            </p>
        </aside>
    );
}

export function CartNotices({ quote }) {
    return (
        <>
            {quote?.minimumRemaining > 0 && (
                <p className="checkout-note">
                    Add {money(quote.minimumRemaining)} more to meet this
                    store's minimum order.
                </p>
            )}
            {quote?.shop?.isOpen === false && (
                <p className="checkout-note error">
                    This store is currently closed.
                </p>
            )}
        </>
    );
}
