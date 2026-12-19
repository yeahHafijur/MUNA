import { usePreferences } from '../../hooks/usePreferences';
import { memo } from 'react';
import { Link } from 'react-router-dom';
import ShopCard from '../ShopCard';

const StoreListing = ({ sortedShops, loading, error, onRetry, activeCategory, setActiveCategory, limit, showViewAll }) => {
    const { t } = usePreferences();
    const displayShops = limit ? sortedShops.slice(0, limit) : sortedShops;

    return (
        <div id="store-listing" className="scroll-mt-24 px-4 pt-2 pb-6 md:mx-4">
            {/* ── Section Header ── */}
            <div className="flex items-center justify-between mb-5 px-1">
                <div className="flex flex-col">
                    <div className="flex items-center gap-2.5">
                        <div className="w-1.5 h-6 bg-amber-400 rounded-full"></div>
                        <h3 className="text-[18px] font-black text-slate-900 tracking-tight leading-none">
                            {activeCategory !== 'All' ? `${activeCategory} Stores` : t('Nearby Shops')}
                        </h3>
                    </div>
                    <p className="text-[11px] font-bold text-slate-400 mt-1.5 pl-4">
                        {error ? 'Store service unavailable' : <>{sortedShops.length} {sortedShops.length === 1 ? 'store' : 'stores'} available near you</>}
                    </p>
                </div>
                {activeCategory !== 'All' && (
                    <button className="text-[11px] font-black text-amber-700 bg-amber-100/70 px-3 py-1.5 rounded-full active:scale-95 transition-transform" onClick={() => setActiveCategory('All')}>✕ Clear</button>
                )}
            </div>

            <div className="space-y-3.5">
                {loading ? (
                    /* Skeleton loaders */
                    [1, 2, 3, 4].map(i => (
                        <div key={i} className="rounded-[22px] overflow-hidden animate-pulse bg-white border border-slate-100 shadow-sm">
                            <div className="w-full h-36 bg-slate-100" />
                            <div className="p-4 space-y-2.5">
                                <div className="h-4 bg-slate-100 w-3/4 rounded-full" />
                                <div className="h-3 bg-slate-50 w-1/2 rounded-full" />
                                <div className="h-3 bg-slate-50 w-1/3 rounded-full" />
                            </div>
                        </div>
                    ))
                ) : error ? (
                    <div role="alert" className="bg-white rounded-2xl border border-slate-100 p-6 text-center">
                        <p className="text-sm text-slate-500 mb-4">Couldn't connect to nearby stores.</p>
                        <button className="btn-primary btn-md" onClick={onRetry}>Try again</button>
                    </div>
                ) : sortedShops.length === 0 ? (
                    <div className="flex flex-col items-center px-5 py-10 bg-white rounded-[32px] border border-amber-100/50 shadow-sm mx-1">
                        <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mb-5 border border-amber-100">
                            <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="#b45309" className="w-8 h-8">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18" />
                            </svg>
                        </div>
                        <h2 className="text-[20px] font-black text-slate-900 text-center mb-2 tracking-tight">
                            We aren't here... yet!
                        </h2>
                        <p className="text-[13px] font-semibold text-slate-500 text-center leading-relaxed mb-8 px-4">
                            MUNA hasn't reached your exact location. Want to be a hero? Help us launch here by referring a local grocery or pharmacy vendor!
                        </p>
                        
                        <Link 
                            to="/profile/vendor-request"
                            className="bg-slate-900 w-full py-4 rounded-2xl flex items-center justify-center shadow-sm hover:bg-slate-800 active:bg-slate-800 gap-2 transition-colors"
                        >
                            <span className="text-white font-black text-[15px]">Refer a Vendor</span>
                            <span className="text-amber-400 text-lg leading-none mt-[-2px]">&rarr;</span>
                        </Link>
                    </div>
                ) : (
                    <div className="mc-stores">
                        {displayShops.map(shop => <ShopCard shop={shop} key={shop._id} />)}
                    </div>
                )}
            </div>

            {/* View All Button */}
            {showViewAll && sortedShops.length > limit && (
                <div className="mt-6 text-center">
                    <Link 
                        to="/all-stores" 
                        className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-slate-900 text-white font-black text-[13px] rounded-2xl active:scale-95 transition-transform shadow-[0_4px_16px_rgba(0,0,0,0.15)]"
                    >
                        View all {sortedShops.length} stores
                        <svg fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                        </svg>
                    </Link>
                </div>
            )}
        </div>
    );
};

export default memo(StoreListing);
