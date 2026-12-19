import Options from './Options';
import { usePreferences } from '../../hooks/usePreferences';
import { ChevronDown, MapPin, Megaphone, Bell } from 'lucide-react';
import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useUnreadNotifications } from '../../hooks/useUnreadNotifications';
import { useUnreadChats } from '../../hooks/useUnreadChats';

const HomeHeader = ({ userLocation, onPressLocation }) => {
    const navigate = useNavigate();
    const { data: unreadNotifications = 0 } = useUnreadNotifications();
    const { data: unreadChats = 0 } = useUnreadChats();

    const unreadCount = unreadNotifications + unreadChats;
    const { data: headerMessage } = useQuery({
        queryKey: ['navbar-message'],
        queryFn: async ({ signal }) => {
            const response = await fetch('/api/settings/navbar-message', { signal });
            if (!response.ok) throw new Error('Header message unavailable');
            return response.json();
        },
    });
    const { t } = usePreferences();
    return (
        <div className="bg-amber-400 px-4 py-4">
            <div className="flex items-center gap-2 max-w-7xl mx-auto text-amber-950">
                <button onClick={onPressLocation} className="flex-1 min-w-0 flex items-center text-left gap-2.5" aria-label={t('Select location')}>
                    <span className="grid place-items-center shrink-0 size-10 rounded-2xl bg-emerald-950 text-amber-300">
                        <MapPin size={21} />
                    </span>
                    <div className="min-w-0">
                        <span className="block text-[11px] leading-4 font-semibold text-amber-950/75">{t('Delivering to')}</span>
                        <div className="flex items-center gap-1">
                            <strong className="truncate text-base leading-6 font-extrabold tracking-tight">{userLocation?.label || t('Select location')}</strong>
                            <ChevronDown size={16} className="shrink-0"/>
                        </div>
                    </div>
                </button>
                <Options />
                <button onClick={() => navigate('/notifications')} aria-label="Notifications"
                    className="w-11 h-11 grid place-items-center bg-white/60 rounded-2xl relative shrink-0">
                    <Bell size={20} />
                    {unreadCount > 0 && <span className="absolute -top-1 right-0 bg-red-600 rounded-full text-xs text-white px-1">{unreadCount}</span>}
                </button>
            </div>
            {headerMessage?.configured && <p className="flex items-center gap-2 mt-3 px-3 py-2 rounded-xl bg-amber-100/60 text-xs leading-4 max-w-7xl mx-auto font-semibold text-amber-950 break-words">
                <Megaphone size={15} className="shrink-0" />
                <span className="min-w-0">
                {[headerMessage.line1, headerMessage.line2].filter(Boolean).join(' ')}</span>
            </p>}
        </div>
    );
};
export default memo(HomeHeader);
