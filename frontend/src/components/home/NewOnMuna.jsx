import { memo } from 'react';
import ShopCard from '../ShopCard';

const NewOnMuna = ({ shops }) => {
    // Sort by createdAt if available, otherwise just take the last added ones
    const newShops = [...shops]
        .sort((a, b) => {
            const dateA = a.createdAt ? new Date(a.createdAt) : new Date(0);
            const dateB = b.createdAt ? new Date(b.createdAt) : new Date(0);
            return dateB - dateA;
        })
        .slice(0, 6);
        
    if (newShops.length === 0) return null;

    return (
        <div className="px-4 py-6 mb-2">
            <div className="flex items-center gap-2 mb-4">
                <span className="text-[18px]">✨</span>
                <h3 className="text-[16px] font-black text-slate-900 tracking-tight">New on MUNA</h3>
            </div>
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-2">
                {newShops.map(shop => (
                    <ShopCard compact key={shop._id} shop={shop} />
                ))}
            </div>
        </div>
    );
};

export default memo(NewOnMuna);
