import { useEffect, useRef, useState } from 'react';
import { usePreferences } from './usePreferences';
import { createVoiceSearch } from '../utils/voiceSearch';

export function useVoiceSearch(onSearch) {
    const { locale, t } = usePreferences();
    const session = useRef(null);
    const [listening, setListening] = useState(false);
    const [status, setStatus] = useState('');
    useEffect(() => () => session.current?.cancel(), []);
    function cancel() {
        session.current?.cancel();
        session.current = null;
        setListening(false);
        setStatus('');
    }
    function toggle() {
        if (session.current) return session.current.stop();
        setListening(true);
        setStatus(t('Listening…'));
        session.current = createVoiceSearch({
            locale,
            onPreview: setStatus,
            onComplete(q, message) {
                session.current = null;
                setListening(false);
                setStatus(t(message));
                if (q) onSearch(q);
            },
        });
        session.current.start();
    }
    return { toggle, cancel, status, listening };
}
