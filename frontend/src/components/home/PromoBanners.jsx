import { useQuery } from '@tanstack/react-query';
import { topBanners } from '../../utils/banners';
import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../../hooks/usePreferences';

const campaigns = [
    ['Grocery', 'Everyday', 'essentials'],
    ['Restaurant', 'Dinner', 'is served'],
    ['Bakery', 'Tea time', 'treats'],
];

function PromoBanners() {
    const { data, dataUpdatedAt } = useQuery({
        queryKey: ['banners'],
        queryFn: async ({ signal }) => {
            const response = await fetch('/api/banners', { signal, cache: 'no-store' });
            if (!response.ok) throw new Error('Banner feed unavailable');
            return response.json();
        },
        select: topBanners,
        refetchOnMount: 'always',
        refetchOnWindowFocus: 'always',
        refetchInterval: 60000,
        retry: 1,
    });
    const [failed, setFailed] = useState({});
    const slides = (data || []).filter(b => failed[b.image] !== dataUpdatedAt);
    return <Carousel key={JSON.stringify(slides.map(b => b.id))} slides={slides}
        onFailure={image => setFailed(prev => ({ ...prev, [image]: dataUpdatedAt }))} />;
}

function Carousel({ slides, onFailure }) {
    const count = slides.length || campaigns.length;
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
        if (paused || count < 2) return;
        const timer = setInterval(() => {
            const el = rail.current;
            if (!el || document.hidden || el.matches(':focus-within') ||
                (window.matchMedia('(hover: hover)').matches && el.matches(':hover'))) return;
            const index = Math.round(el.scrollLeft / (el.firstElementChild.offsetWidth + 14));
            slide((index + 1) % count);
        }, 3000);
        return () => clearInterval(timer);
    }, [paused, count]);
    const cards = slides.map(({ id, image, link }, i) => {
        const picture = <img src={image} alt={`Promotion ${i + 1}`} loading={i ? 'lazy' : 'eager'}
            onError={() => onFailure(image)} className="w-full h-full object-contain bg-amber-50" />;
        if (!link) return <div key={id} className="h-full">{picture}</div>;
        return link.startsWith('/')
            ? <Link key={id} className="block h-full" to={link}>{picture}</Link>
            : <a key={id} className="block h-full" href={link}>{picture}</a>;
    });
    if (!slides.length) for (const [category, first, second] of campaigns) {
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
                    <div key={card.key} className="snap-start shrink-0 w-full rounded-[20px] overflow-hidden [container-type:inline-size]" style={{ aspectRatio: slides.length ? 2.25 : 2 }}>
                        {card}
                    </div>
                ))}
            </div>
            {cards.length > 1 && <div className="flex justify-center mt-1">
                {cards.map((card, i) => <button key={card.key} type="button" onClick={() => slide(i)} aria-label={slides.length ? `Promotion ${i + 1}` : t(campaigns[i][0])}
                    aria-current={i === active} className="grid place-items-center h-6 min-w-6 px-1"><span className={i === active ? 'rounded-full h-1.5 w-5 bg-amber-500' : 'rounded-full size-1.5 bg-slate-300'} /></button>)}
            </div>}
        </div>
    );
}

export default memo(PromoBanners);
