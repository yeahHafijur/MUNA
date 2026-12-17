import { memo, useState, useMemo } from 'react';
import ProductRail from './ProductRail';

const collections = [
    {
        title: 'Breakfast Essentials 🍳',
        subtitle: 'Start your day right',
        keywords: ['milk', 'bread', 'egg', 'butter', 'poha', 'oats', 'tea', 'coffee'],
        bgColor: 'bg-orange-50'
    },
    {
        title: 'Snacks & Munchies 🍿',
        subtitle: 'For your cravings',
        keywords: ['chips', 'namkeen', 'biscuit', 'maggi', 'noodles', 'chocolate', 'kurkure'],
        bgColor: 'bg-purple-50'
    },
    {
        title: 'Cold Drinks & Juices 🥤',
        subtitle: 'Stay refreshed',
        keywords: ['coke', 'pepsi', 'sprite', 'juice', 'maaza', 'frooti', 'water', 'soda'],
        bgColor: 'bg-blue-50'
    }
];

const CuratedCollections = ({ featuredProducts }) => {
    const [selection] = useState(Math.random);
    const activeCollection = useMemo(() => {
        if (!featuredProducts?.length) return null;
        const validCollections = collections.map(collection => {
            const matchedProducts = featuredProducts
                .filter(prod => {
                    const name = prod.name?.toLowerCase() || '';
                    const cat = prod.category?.name?.toLowerCase() || (typeof prod.category === 'string' ? prod.category.toLowerCase() : '');
                    return collection.keywords.some(kw => name.includes(kw) || cat.includes(kw));
                })
                .slice(0, 5);
            return { ...collection, matchedProducts };
        }).filter(c => c.matchedProducts.length > 0);

        return validCollections[Math.floor(selection * validCollections.length)];
    }, [featuredProducts, selection]);

    if (!activeCollection) return null;

    return (
        <div className="mt-2">
            <section className={`mb-6 py-5 ${activeCollection.bgColor} border-y border-slate-100/50`}>
                <div className="px-4 mb-3">
                    <h3 className="text-[18px] font-black text-slate-900 tracking-tight">{activeCollection.title}</h3>
                    <p className="text-[12px] font-medium text-slate-600 mt-0.5">{activeCollection.subtitle}</p>
                </div>
                <ProductRail products={activeCollection.matchedProducts} />
            </section>

        </div>
    );
};

export default memo(CuratedCollections);
