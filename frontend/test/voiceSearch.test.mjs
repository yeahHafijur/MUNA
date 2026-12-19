import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createVoiceSearch } from '../src/utils/voiceSearch.js';

function setup(t) {
    const previews = [], searches = [];
    let mic;
    class Recognizer {
        start() { mic = this; }
        stop() { this.stopped = true; }
        abort() { this.aborted = true; }
        result(transcript, isFinal = false) {
            this.onresult({ results: [Object.assign([{ transcript }], { isFinal })] });
        }
    }
    globalThis.window = { webkitSpeechRecognition: Recognizer };
    const session = createVoiceSearch({
        locale: 'en-IN',
        onPreview: text => previews.push(text),
        onComplete: (q, error) => searches.push({ q, error }),
    });
    t.after(() => { session.cancel(); delete globalThis.window; });
    return { session, previews, searches, start() { session.start(); return mic; } };
}

test('Stop waits for the final phrase and sends one clean search', t => {
    const { session, previews, searches, start } = setup(t);
    const mic = start();
    assert.equal(mic.lang, 'en-IN');
    assert.equal(mic.interimResults, true);
    mic.result('milk');
    session.stop();
    assert.equal(mic.stopped, true);
    assert.equal(mic.aborted, undefined);
    assert.deepEqual(previews, ['milk']);
    assert.deepEqual(searches, []);
    mic.result('  milk   1.5 L. ', true);
    mic.onend();
    assert.deepEqual(searches, [{ q: 'milk 1.5 L', error: '' }]);
});

test('end without a final result uses the latest nonempty preview', t => {
    const { start, searches } = setup(t);
    const mic = start();
    mic.result('চাহ');
    mic.result('চাহ পাত।');
    mic.result('');
    mic.onend();
    assert.deepEqual(searches, [{ q: 'চাহ পাত', error: '' }]);
});

test('leaving search ignores late voice events', t => {
    const { start, session, searches } = setup(t);
    const mic = start();
    mic.result('apple');
    session.cancel();
    mic.result('apple pie', true);
    mic.onend();
    assert.equal(mic.aborted, true);
    assert.deepEqual(searches, []);
});

test('permission denial discards partial text and explains how to retry', t => {
    const { start, searches } = setup(t);
    const mic = start();
    mic.result('milk');
    mic.onerror({ error: 'not-allowed' });
    mic.onend();
    assert.equal(searches.length, 1);
    assert.equal(searches[0].q, '');
    assert.match(searches[0].error, /microphone access/);
});

test('unsupported browsers offer keyboard dictation', t => {
    const { start, searches } = setup(t);
    delete window.webkitSpeechRecognition;
    start();
    assert.match(searches[0].error, /keyboard mic/);
});

test('silent sessions offer retry and release the mic', t => {
    const { start, searches } = setup(t);
    start().onend();
    assert.match(searches[0].error, /retry/);
});

test('category artwork matches across both clients', () => {
    const art = root => JSON.parse(readFileSync(new URL(root + '/src/components/home/categoryArt.json', import.meta.url)));
    assert.deepEqual(art('..'), art('../../muna-app'));
});
