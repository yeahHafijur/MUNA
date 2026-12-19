import { Search } from 'lucide-react';
import { usePreferences } from '../../hooks/usePreferences';
import { useVoiceSearch } from '../../hooks/useVoiceSearch';
import VoiceButton from '../VoiceButton';

export default function GlobalSearchBar({ navigate }) {
    const { t } = usePreferences();
    const voice = useVoiceSearch(q => navigate('/search?q=' + encodeURIComponent(q)));
    return <div className="px-4 pt-2 max-w-3xl mx-auto">
        <div className="flex items-center rounded-2xl border border-slate-200 shadow-sm bg-white pr-1">
            <button onClick={() => { voice.cancel(); navigate('/search'); }}
                className="flex flex-1 min-w-0 items-center gap-3 text-sm text-slate-600 text-left p-3.5">
                <Search size={19} className="shrink-0" />
                <span aria-live="polite" className="truncate">{voice.listening ? voice.status : t('Search products, shops…')}</span>
            </button>
            <VoiceButton voice={voice} />
        </div>
        {!voice.listening && voice.status && <p role="status" className="text-xs text-slate-700 pt-2">{voice.status}</p>}
    </div>;
}
