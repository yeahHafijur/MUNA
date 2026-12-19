const errors = {
    'not-allowed': 'Allow microphone access in settings, then try again.',
    'audio-capture': 'Check your microphone and try again.',
    network: 'Check your connection and try again.',
    'no-speech': 'No speech detected. Tap the mic to retry.',
    'language-not-supported': 'Voice search is unavailable in this language.',
};

export function createVoiceSearch({ locale, onPreview, onComplete }) {
    let voice, timeout, finished = false, preview = '';
    function finish(error) {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        if (error === 'aborted') return onComplete('', '');
        if (preview && (!error || error === 'no-speech')) return onComplete(preview, '');
        onComplete('', errors[error || 'no-speech'] || 'Use your keyboard mic or type to search.');
    }
    function expire() {
        finish();
        voice.abort();
    }
    return {
        start() {
            const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!Recognition || window.isSecureContext === false) return finish('unsupported');
            try {
                voice = new Recognition();
                voice.lang = locale;
                voice.interimResults = true;
                voice.continuous = false;
                voice.onresult = ({ results }) => {
                    if (finished) return;
                    const parts = Array.from(results);
                    const text = parts.map(part => part[0]?.transcript || '').join(' ')
                        .replace(/\s+/g, ' ').trim().replace(/[.,!?।。]+$/u, '').trim().slice(0, 100);
                    if (text) {
                        preview = text;
                        onPreview(text);
                    }
                    if (parts.length && parts.every(part => part.isFinal)) finish();
                };
                voice.onerror = event => finish(event.error);
                voice.onend = () => finish();
                timeout = setTimeout(expire, 20000);
                voice.start();
            } catch (error) {
                finish(error.name === 'NotAllowedError' ? 'not-allowed' : 'unsupported');
            }
        },
        stop() {
            if (finished) return;
            clearTimeout(timeout);
            timeout = setTimeout(expire, 2500);
            try { voice.stop(); } catch { expire(); }
        },
        cancel() {
            if (finished) return;
            finished = true;
            clearTimeout(timeout);
            voice?.abort();
        },
    };
}
