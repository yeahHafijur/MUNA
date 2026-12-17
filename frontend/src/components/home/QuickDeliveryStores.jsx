import { memo } from 'react';
import ShopCard from '../ShopCard';

const QuickDeliveryStores = ({ shops }) => {
    // Only shops within 2km that are open
    const quickShops = shops.filter(s => s.distance < 2 && s.isOpen);

    if (quickShops.length === 0) return null;

    return (
        <div className="px-4 py-5">
            <div className="flex items-center gap-2 mb-3.5">
                <span className="text-[18px]">⚡</span>
                <div>
                    <h3 className="text-[15px] font-black text-slate-900 tracking-tight leading-none">Quick Delivery</h3>
                    <p className="text-[10px] font-bold text-emerald-600 mt-0.5">Open within 2 km</p>
                </div>
            </div>
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-2">
                {quickShops.slice(0, 10).map(shop => (
                    <ShopCard compact key={shop._id} shop={shop} />
                ))}
            </div>
        </div>
    );
};

export default memo(QuickDeliveryStores);
