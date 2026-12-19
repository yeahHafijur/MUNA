import { usePreferences } from '../hooks/usePreferences';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, Star, Store } from 'lucide-react';
import { optimizeImage } from '../utils/imageUtils';
import { categoryLabel } from '../utils/shopping';
import './storefront.css';

export function ShopPhoto({ shop }) {
    const { lowData } = usePreferences();
    const [failed, setFailed] = useState(null);
    return <div className="mc-shop-photo">
        {shop.image && failed !== shop.image ?
            <img src={optimizeImage(shop.image, lowData ? 300 : 640, lowData)} alt="" loading="lazy" onError={() => setFailed(shop.image)} /> :
            <Store size={44} strokeWidth={1.4} />}
    </div>;
}

export function ShopStatus({ shop }) {
    const { t } = usePreferences();
    return <div className="mc-meta">
        <span className={shop.isOpen ? 'mc-open' : ''}>{t(shop.isOpen ? 'Open now' : 'Closed')}</span>
        {Number(shop.rating) > 0 && <span><Star size={13} fill="#fbbf24" color="#b45309" />{shop.rating}</span>}
    </div>;
}

export default function ShopCard({ shop, compact }) {
    const km = shop.distance;
    const distance = Number.isFinite(km) && km >= 0 ?
        (km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km') : '';
    const category = categoryLabel(shop.category);
    return (
        <Link to={'/shop/' + shop._id} className={'mc-shop' + (compact ? ' mc-compact' : '')}>
            <ShopPhoto shop={shop} />
            <div className="mc-shop-copy">
                <ShopStatus shop={shop} />
                <h3>{shop.name}</h3>
                {category && <p>{category}</p>}
                {(distance || shop.address) && <div className="mc-location">
                    <MapPin size={14} /><span>{[distance, shop.address].filter(Boolean).join(' · ')}</span>
                </div>}
            </div>
            <span className="mc-arrow"><ArrowUpRight size={18} /></span>
        </Link>
    );
}
