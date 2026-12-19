import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { optimizeImage } from '../../utils/imageUtils';
import { usePreferences } from '../../hooks/usePreferences';

const campaigns = [
    ['Grocery', 'Everyday', 'essentials'],
    ['Restaurant', 'Dinner', 'is served'],
    ['Bakery', 'Tea time', 'treats'],
];

function PromoBanners({ banners = [] }) {
    const { lowData, t } = usePreferences();
    const [active, setActive] = useState(0);
    const cards = banners.map(b => (
        <a key={b._id} href={b.link || undefined} className="block h-full">
            <img src={optimizeImage(b.image, lowData ? 480 : 960, lowData)} alt={b.title || 'Promotion'} className="w-full h-full object-cover" />
        </a>
    ));
    for (const [category, first, second] of campaigns) {
        const dark = category === 'Restaurant';
        cards.push(
            <Link key={category} to="/all-stores" state={{ category }}
                className="relative flex h-full flex-col justify-center items-start pl-[5%] gap-[7%]"
                style={{ color: dark ? '#fff7dc' : '#063d30' }}>
                <img src={'/muna-' + category.toLowerCase() + '.jpg'} alt="" className="absolute inset-0 w-full h-full" />
                <span className="relative text-[2.6cqw] tracking-[0.2em] font-black uppercase">MUNA</span>
                <strong className="relative text-[6.4cqw] leading-[1.02] tracking-tight font-black">{first}<br/>{second}</strong>
                <span className="relative px-[3%] py-[1.6%] rounded-full text-[3cqw] font-bold"
                    style={{ backgroundColor: dark ? '#ffc047' : '#063d30', color: dark ? '#063d30' : 'white' }}>
                    {t(category)} →
                </span>
            </Link>
        );
    }
    const visible = lowData ? cards.slice(0, 1) : cards;
    return (
        <div className="px-4 pt-5 pb-1">
            <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                onScroll={({ currentTarget: el }) => setActive(Math.round(el.scrollLeft / (el.firstElementChild.offsetWidth + 14)))}>
                {visible.map(card => (
                    <div key={card.key} className="snap-start shrink-0 w-full sm:w-[calc((100%-14px)/2)] lg:w-[calc((100%-28px)/3)] aspect-[2/1] rounded-[20px] overflow-hidden [container-type:inline-size]">
                        {card}
                    </div>
                ))}
            </div>
            {visible.length > 1 && <div className="flex sm:hidden justify-center gap-1.5 mt-3">
                {visible.map((card, i) => <span key={card.key} className={i === active ? 'rounded-full h-1.5 w-5 bg-amber-500' : 'rounded-full size-1.5 bg-slate-300'} />)}
            </div>}
        </div>
    );
}

export default memo(PromoBanners);
