import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockBodyScroll } from '../src/utils/modalScrollLock.js';

test('nested dialogs restore scrolling even when closed out of order', () => {
    const previousDocument = globalThis.document;
    globalThis.document = { body: { style: { overflow: 'auto' } } };
    try {
        const closeOuter = lockBodyScroll();
        const closeInner = lockBodyScroll();
        assert.equal(document.body.style.overflow, 'hidden');
        closeOuter();
        assert.equal(document.body.style.overflow, 'hidden');
        closeInner();
        assert.equal(document.body.style.overflow, 'auto');
        closeInner();
        assert.equal(document.body.style.overflow, 'auto');
    } finally { globalThis.document = previousDocument; }
});
