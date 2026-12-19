import Options from './Options';
import { usePreferences } from '../../hooks/usePreferences';
import { ChevronDown } from 'lucide-react';
import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useUnreadNotifications } from '../../hooks/useUnreadNotifications';
import { useUnreadChats } from '../../hooks/useUnreadChats';

const IconBell = () => (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
    </svg>
);

const IconMapPin = () => (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
    </svg>
);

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
        <div className="bg-amber-400 px-4 py-3">
            <div className="flex items-center gap-3 max-w-7xl mx-auto text-amber-950">
                <button onClick={onPressLocation} className="flex-1 min-w-0 flex items-center text-left gap-2" aria-label={t('Select location')}>
                    <IconMapPin />
                    <div className="min-w-0">
                        <span className="text-xs font-semibold">{t('Delivering to')}</span>
                        <div className="flex items-center gap-1">
                            <strong className="truncate">{userLocation?.label || t('Select location')}</strong>
                            <ChevronDown size={16}/>
                        </div>
                    </div>
                </button>
                <Options />
                <button onClick={() => navigate('/notifications')} aria-label="Notifications"
                    className="w-11 h-11 grid place-items-center bg-white/40 rounded-full relative">
                    <IconBell />
                    {unreadCount > 0 && <span className="absolute -top-1 right-0 bg-red-600 rounded-full text-xs text-white px-1">{unreadCount}</span>}
                </button>
            </div>
            {headerMessage?.configured && <p className="text-xs max-w-7xl mx-auto font-medium text-amber-950">
                {[headerMessage.line1, headerMessage.line2].filter(Boolean).join(' ')}
            </p>}
        </div>
    );
};
export default memo(HomeHeader);
