import { useState } from 'react';
import { Milk, Pill, Store } from 'lucide-react';
import { usePreferences } from '../../hooks/usePreferences';
import { optimizeImage } from '../../utils/imageUtils';
import art from './categoryArt.json';

function artwork(name) {
    if (name === 'All') return art.all;
    if (/fertili[sz]er|seed/i.test(name)) return art.seed;
    if (/flower|plant/i.test(name)) return art.flower;
    if (/fruit|vegetable/i.test(name)) return art.produce;
    if (/meat|butcher|chicken/i.test(name)) return art.meat;
    if (/bakery|bread/i.test(name)) return art.bakery;
    if (/restaurant|food|cafe/i.test(name)) return art.restaurant;
    if (/grocery|kirana|daily market/i.test(name)) return art.grocery;
}

const labels = {
    All: 'All Shops',
    'Fertilizer And Seed': 'Seeds & Fertilizer',
    'Fruits & Vegetables': 'Fruit & Veg',
};

function CategoryTile({ category, selected, onSelect, expanded }) {
    const { t, lowData } = usePreferences();
    const { name, image } = category;
    const illustration = artwork(name);
    const Icon = /pharm|medic/i.test(name) ? Pill : /dairy|milk/i.test(name) ? Milk : Store;
    const [failed, setFailed] = useState(null);
    const showImage = !lowData && image && image !== failed && (expanded || !illustration);
    const label = expanded ? name : labels[name] || name;
    return (
        <button type="button" aria-pressed={selected} onClick={() => onSelect(name)}
            className="group min-w-0 flex flex-col items-center gap-2 rounded-2xl focus-visible:outline-emerald-700 active:scale-95 transition-transform">
            <span style={{ backgroundColor: illustration?.background || '#e6f2fb' }}
                className={`w-full h-[72px] sm:h-24 flex items-center justify-center rounded-[18px] overflow-hidden ${selected && name !== 'All' ? 'ring-2 ring-emerald-700 ring-offset-2' : ''}`}>
                {showImage ? (
                    <img src={optimizeImage(image, 240)} alt="" loading="lazy" onError={() => setFailed(image)}
                        className="w-full h-full object-cover" />
                ) : illustration ? (
                    <svg viewBox="0 0 64 64" aria-hidden="true" className="w-[72%] h-[76%] max-w-[74px] transition-transform motion-safe:group-hover:scale-110">
                        {illustration.paths.map(([fill, d]) => <path key={d} fill={fill} d={d} />)}
                    </svg>
                ) : <Icon size={32} color="#256589" />}
            </span>
            <span className={`text-xs sm:text-sm font-bold text-center leading-4 [overflow-wrap:anywhere] ${selected ? 'text-emerald-800' : 'text-slate-800'}`}>
                {t(label)}
            </span>
        </button>
    );
}

export default function CategoryGrid({ categoryList, activeCategory, onSelect, expanded = false }) {
    const all = categoryList.find(cat => cat.name === 'All');
    const visible = expanded ? categoryList : [
        ...categoryList.filter(cat => cat.name !== 'All').slice(0, all ? 7 : 8),
        ...(all ? [all] : []),
    ];
    return (
        <div className="grid grid-cols-4 md:grid-cols-8 gap-x-2.5 gap-y-4 sm:gap-x-4">
            {visible.map(category => (
                <CategoryTile key={category.name} category={category} expanded={expanded}
                    selected={activeCategory === category.name} onSelect={onSelect} />
            ))}
        </div>
    );
}
