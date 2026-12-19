import { memo } from 'react';
import { ChevronRight } from 'lucide-react';
import { usePreferences } from '../../hooks/usePreferences';
import CategoryGrid from './CategoryGrid';

const ShopByCategory = ({ categoryList, activeCategory, setActiveCategory, setShowAllCategories }) => {
    const { t } = usePreferences();
    function select(name) {
        setActiveCategory(name);
        document.getElementById('store-listing')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return (
        <section className="bg-white px-4 pt-3 pb-5 mb-2 md:rounded-2xl md:mx-4">
            <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-extrabold tracking-tight text-slate-900">{t('Shop by Category')}</h3>
                <button type="button" className="flex items-center gap-0.5 text-xs font-bold text-emerald-800 py-3"
                    onClick={() => setShowAllCategories(true)}>
                    {t('View All')} <ChevronRight size={15} />
                </button>
            </div>
            <CategoryGrid categoryList={categoryList} activeCategory={activeCategory} onSelect={select} />
        </section>
    );
};

export default memo(ShopByCategory);
