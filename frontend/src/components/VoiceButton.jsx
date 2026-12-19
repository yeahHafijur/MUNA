import { Mic, Square } from 'lucide-react';
import { usePreferences } from '../hooks/usePreferences';

export default function VoiceButton({ voice }) {
    const { t } = usePreferences();
    return (
        <button type="button" onClick={voice.toggle} aria-pressed={voice.listening}
            aria-label={t(voice.listening ? 'Stop listening' : 'Voice search')}
            className={`flex items-center justify-center h-10 w-10 shrink-0 rounded-xl ${voice.listening ? 'bg-emerald-800 text-white' : 'bg-emerald-50 text-emerald-800'}`}>
            {voice.listening ? <Square size={16} fill="currentColor" /> : <Mic size={20} />}
        </button>
    );
}
