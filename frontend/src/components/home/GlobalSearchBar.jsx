import { useEffect, useRef, useState } from 'react';
import { Mic, Search, Square } from 'lucide-react';
import { usePreferences } from '../../hooks/usePreferences';

export default function GlobalSearchBar({ navigate }) {
    const { t, locale } = usePreferences();
    const session = useRef(null);
    const [listening, setListening] = useState(false);
    const [failed, setFailed] = useState(false);
    useEffect(() => () => {
        const active = session.current;
        session.current = null;
        active?.abort();
    }, []);
    function listen() {
        if (session.current) return session.current.abort();
        setFailed(false);
        try {
            const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            const voice = new Recognition();
            session.current = voice;
            voice.lang = locale;
            voice.onresult = event => {
                const q = event.results[0][0].transcript.trim().slice(0, 100);
                if (q && voice === session.current) navigate('/search?q=' + encodeURIComponent(q));
            };
            voice.onerror = event => {
                if (voice === session.current && event.error !== 'aborted') setFailed(true);
            };
            voice.onend = () => {
                if (voice !== session.current) return;
                setListening(false);
                session.current = null;
            };
            voice.start();
            setListening(true);
        } catch {
            session.current = null;
            setListening(false);
            setFailed(true);
        }
    }
    return <div className="px-4 pt-2 max-w-3xl mx-auto">
        <div className="flex items-center rounded-2xl border border-slate-200 shadow-sm bg-white">
            <button onClick={() => navigate('/search')} className="flex flex-1 items-center gap-3 text-sm text-slate-600 text-left p-3.5">
                <Search size={19}/>{t(listening ? 'Listening…' : 'Search products, shops…')}
            </button>
            <button className="border-l border-slate-200 px-4 py-3 text-emerald-800" onClick={listen}
                aria-label={t('Voice search')} aria-pressed={listening}>
                {listening ? <Square size={20}/> : <Mic size={20}/>}
            </button>
        </div>
        {failed && <p role="status" className="text-xs pt-1">{t('Voice unavailable. Try typing.')}</p>}
    </div>;
}
