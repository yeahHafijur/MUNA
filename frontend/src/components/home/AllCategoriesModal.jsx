import { memo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { usePreferences } from '../../hooks/usePreferences';
import CategoryGrid from './CategoryGrid';

const AllCategoriesModal = ({ showAllCategories, setShowAllCategories, categoryList, activeCategory, setActiveCategory }) => {
    const { t } = usePreferences();
    if (!showAllCategories) return null;
    function select(name) {
        setShowAllCategories(false);
        setActiveCategory(name);
        requestAnimationFrame(() => document.getElementById('store-listing')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
    return (
        <div role="dialog" aria-modal="true" aria-label={t('All categories')}
            className="fixed inset-0 z-[200] bg-white flex flex-col">
            <div className="flex items-center gap-3 p-4 border-b border-slate-100">
                <button type="button" aria-label={t('Close')} onClick={() => setShowAllCategories(false)}
                    className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-600">
                    <ArrowLeft size={20} />
                </button>
                <h2 className="text-base font-extrabold text-slate-900 tracking-tight">{t('All categories')}</h2>
            </div>
            <div className="overflow-y-auto p-4 max-w-7xl mx-auto w-full">
                <CategoryGrid expanded categoryList={categoryList} activeCategory={activeCategory} onSelect={select} />
            </div>
        </div>
    );
};

export default memo(AllCategoriesModal);
