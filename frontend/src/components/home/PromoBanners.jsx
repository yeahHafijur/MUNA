import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../../hooks/usePreferences';

const campaigns = [
    ['Grocery', 'Everyday', 'essentials'],
    ['Restaurant', 'Dinner', 'is served'],
    ['Bakery', 'Tea time', 'treats'],
];

function PromoBanners() {
    const { t } = usePreferences();
    const [active, setActive] = useState(0);
    const rail = useRef(null);
    const [paused, setPaused] = useState(false);
    function slide(index) {
        const el = rail.current;
        if (!el) return;
        el.scrollTo({ left: index * (el.firstElementChild.offsetWidth + 14), behavior: 'smooth' });
    }
    useEffect(() => {
        if (paused) return;
        const timer = setInterval(() => {
            const el = rail.current;
            if (!el || document.hidden || el.matches(':focus-within') ||
                (window.matchMedia('(hover: hover)').matches && el.matches(':hover'))) return;
            const index = Math.round(el.scrollLeft / (el.firstElementChild.offsetWidth + 14));
            slide((index + 1) % campaigns.length);
        }, 3000);
        return () => clearInterval(timer);
    }, [paused]);
    const cards = [];
    for (const [category, first, second] of campaigns) {
        const dark = category === 'Restaurant';
        cards.push(
            <Link key={category} to="/all-stores" state={{ category }}
                className="relative flex h-full flex-col justify-center items-start pl-[5%] gap-[7%]"
                style={{ color: dark ? '#fff7dc' : '#063d30' }}>
                <img src={'/muna-' + category.toLowerCase() + '.jpg'} loading={category === "Grocery" ? "eager" : "lazy"} alt="" className="absolute inset-0 w-full h-full" />
                <span className="relative text-[2.6cqw] tracking-[0.2em] font-black uppercase">MUNA</span>
                <strong className="relative text-[6.4cqw] leading-[1.02] tracking-tight font-black">{first}<br/>{second}</strong>
                <span className="relative px-[3%] py-[1.6%] rounded-full text-[3cqw] font-bold"
                    style={{ backgroundColor: dark ? '#ffc047' : '#063d30', color: dark ? '#063d30' : 'white' }}>
                    {t(category)} →
                </span>
            </Link>
        );
    }
    return (
        <div className="w-full min-w-0 max-w-3xl mx-auto px-4 pt-3 pb-1">
            <div ref={rail} onTouchStart={() => setPaused(true)} onTouchEnd={() => setPaused(false)}
                onTouchCancel={() => setPaused(false)} className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                onScroll={({ currentTarget: el }) => setActive(Math.round(el.scrollLeft / (el.firstElementChild.offsetWidth + 14)))}>
                {cards.map(card => (
                    <div key={card.key} className="snap-start shrink-0 w-full aspect-[2/1] rounded-[20px] overflow-hidden [container-type:inline-size]">
                        {card}
                    </div>
                ))}
            </div>
            {cards.length > 1 && <div className="flex justify-center mt-1">
                {cards.map((card, i) => <button key={card.key} type="button" onClick={() => slide(i)} aria-label={t(campaigns[i][0])}
                    aria-current={i === active} className="grid place-items-center h-6 min-w-6 px-1"><span className={i === active ? 'rounded-full h-1.5 w-5 bg-amber-500' : 'rounded-full size-1.5 bg-slate-300'} /></button>)}
            </div>}
        </div>
    );
}

export default memo(PromoBanners);
