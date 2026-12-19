import { usePreferences } from '../hooks/usePreferences';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Package, Plus, Store } from 'lucide-react';
import { optimizeImage } from '../utils/imageUtils';
import { categoryLabel } from '../utils/shopping';
import './storefront.css';

export default function ProductCard({
    product, onClick, onAddClick, quantity = 0, onIncrement, onDecrement,
    productUrl, shopUrl, children,
}) {
    const [failed, setFailed] = useState(null);
    const { name, image, deliveryTime } = product;
    const price = Number(product.price || 0);
    const mrp = Number(product.mrp);
    const discount = mrp > price ? Math.floor(100 * (mrp - price) / mrp) : 0;
    const closed = product.shopIsOpen === false || product.shopId?.isOpen === false;
    const { t, lowData } = usePreferences();
  const status = closed ? 'Shop closed' : product.inStock === false ? 'Out of stock' : '';
    const seller = product.shopName || product.shopId?.name;
    const unit = product.quantity || categoryLabel(product.category);
    const title = productUrl ? <Link to={productUrl}>{name}</Link> :
        <button type="button" onClick={onClick}>{name}</button>;

    return (
        <article className="mc-product">
            <div className="mc-photo">
                {image && failed !== image ?
                    <img src={optimizeImage(image, lowData ? 220 : 480, lowData)} loading="lazy" alt="" onError={() => setFailed(image)} /> :
                    <Package size={38} strokeWidth={1.4} />}
                {status ? <span className="mc-status">{status}</span> :
                    discount > 0 && <span className="mc-sale">{discount}% OFF</span>}
            </div>
            {children}
            <div className="mc-copy">
                <div className="mc-unit">{[unit, deliveryTime].filter(Boolean).join(' · ')}</div>
                <h3>{title}</h3>
                {shopUrl ? <Link className="mc-seller" to={shopUrl}><Store size={13} /><span>{seller || 'View store'}</span></Link> :
                    seller && <div className="mc-seller"><Store size={13} /><span>{seller}</span></div>}
                <div className="mc-price">₹{price}{mrp > price && <del>₹{mrp}</del>}</div>
                {quantity > 0 ? (
                    <div className="mc-buy">
                        <button type="button" aria-label={'Decrease ' + name} onClick={onDecrement}><Minus size={17} /></button>
                        <span aria-live="polite">{quantity}</span>
                        <button type="button" aria-label={'Increase ' + name} disabled={!!status || quantity >= 50} onClick={onIncrement}><Plus size={17} /></button>
                    </div>
                ) : (
                    <button type="button" className="mc-buy" disabled={!!status} onClick={onAddClick || onClick}
                        aria-label={(onAddClick ? 'Add ' : 'View ') + name}>
                        {onAddClick && !status && <Plus size={17} />} {t(status || (onAddClick ? 'Add to cart' : 'View item'))}
                    </button>
                )}
            </div>
        </article>
    );
}
