import { MapPin, Navigation, Phone } from 'lucide-react';
import { ShopPhoto, ShopStatus } from '../ShopCard';

export default function ShopHero({ shop }) {
    if (!shop) return null;
    const [lng, lat] = shop.location?.coordinates || [];
    const phone = shop.vendorId?.phone;
    return (
        <div className="mc-hero">
            <ShopPhoto shop={shop} />
            <section>
                <ShopStatus shop={shop} />
                <h1>{shop.name}</h1>
                {shop.address && <p><MapPin size={16} />{shop.address}</p>}
                <footer>
                    {phone && <a href={'tel:' + phone}><Phone size={16} />{phone}</a>}
                    {Number.isFinite(lat) && Number.isFinite(lng) &&
                        <a target="_blank" rel="noopener noreferrer"
                            href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}>
                            <Navigation size={16} />Directions
                        </a>}
                </footer>
            </section>
        </div>
    );
}
