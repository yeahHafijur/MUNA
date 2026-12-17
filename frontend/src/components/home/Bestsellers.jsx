import { memo } from 'react';
import ProductRail from './ProductRail';

const Bestsellers = ({ featuredProducts }) => {
    if (!featuredProducts || featuredProducts.length === 0) return null;

    return (
        <div className="bg-white py-6 border-b border-slate-100 mb-2 md:rounded-2xl md:mx-4 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between px-4 mb-4">
                <h3 className="text-[15px] font-black text-slate-900">Bestsellers</h3>
            </div>
            <ProductRail products={featuredProducts.slice(0, 8)} />
        </div>
    );
};

export default memo(Bestsellers);
