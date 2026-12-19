import { memo } from 'react';
import { UserRound, Package, Store, Heart, ShieldCheck, Settings } from 'lucide-react';
import { usePreferences } from '../../hooks/usePreferences';

const links = [
  ['My Account', '/profile', UserRound],
  ['My Orders', '/profile/orders', Package],
  ['Daily Market', '/daily-market', Store],
  ['Wishlist', '/profile/wishlist', Heart],
  ['Privacy Policy', '/privacy-policy', ShieldCheck],
  ['Settings', '/profile/settings', Settings],
];

function HomeFooter({ navigate }) {
  const { t } = usePreferences();
  return (
    <footer className="mt-4 overflow-hidden rounded-t-[28px] bg-amber-50 text-emerald-950">
      <div className="bg-amber-400">
        <div className="relative max-w-3xl mx-auto flex items-center gap-3 px-5 h-28">
          <svg aria-hidden="true" className="absolute bottom-0 right-0 h-full w-[46%]" viewBox="0 0 180 110" preserveAspectRatio="none">
            <circle cx="117" cy="43" r="31" fill="#ffeb98" />
        <path d="M0 100Q40 35 82 62T180 38V110H0Z" fill="#91b846" />
        <path d="M38 110Q82 70 180 46V110Z" fill="#328557" />
        <path d="M124 66V49H148V59Z" fill="#ffe6a4" />
        <path d="M119 50L132 38H144L153 50Z M133 62V54H139V61Z" fill="#084b38" />
        <path d="M0 88Q67 63 180 105V110H0Z" fill="#137556" />
        <path d="M40 110Q104 70 180 68V110Z" fill="#064e3b" />
        <path d="M66 110Q107 82 180 75M95 110Q135 87 180 85M132 110Q151 99 180 96" stroke="#339568" strokeWidth="3" fill="none" />
        <path d="M48 30q5 -4 10 1q4 -6 10 -4M69 17q4 -3 7 1q4 -5 8 -4" stroke="#064e3b" strokeWidth="2" strokeLinecap="round" fill="none" />
          </svg>
          <img src="/muna-logo-new.png" alt="" className="w-11 h-11 rounded-xl object-contain bg-amber-100 p-1" />
          <div className="relative">
            <h4 className="text-2xl font-black tracking-tight">MUNA</h4>
            <p className="text-xs font-bold">Made in Assam</p>
          </div>
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 py-5">
        <nav className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {links.map(([label, path, Icon]) => (
            <button key={path} onClick={() => navigate(path)}
              className="flex items-center gap-2.5 min-h-12 px-3 py-2 text-left rounded-2xl bg-white border border-amber-100 text-[13px] font-bold hover:bg-amber-100 active:scale-95 transition">
              <Icon size={18} className="text-emerald-700 shrink-0" />{t(label)}
            </button>
          ))}
        </nav>
        <a href="https://play.google.com/store/apps/details?id=app.vercel.muna_opal.twa" target="_blank" rel="noreferrer"
          className="mt-5 flex flex-wrap items-center justify-between gap-1 bg-emerald-950 rounded-2xl px-4 py-3">
          <div>
            <h4 className="text-amber-300 font-extrabold text-base">Get the MUNA app</h4>
            <p className="text-emerald-50 text-xs mt-1">Shop local on Android</p>
          </div>
          <img src="https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png"
            alt="Get it on Google Play" loading="lazy" className="w-32" />
        </a>
        <p className="text-center mt-5 text-xs text-emerald-900">© {new Date().getFullYear()} MUNA. All rights reserved.</p>
      </div>
    </footer>
  );
}

export default memo(HomeFooter);
