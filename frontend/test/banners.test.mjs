import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { topBanners } from '../src/utils/banners.js';

const banner = (id, props = {}) => ({
    _id: id, position: 'top', isActive: true, image: '/' + id + '.jpg', sortOrder: 0, ...props,
});
const hidden = [banner('hidden', { isActive: false }), banner('middle', { position: 'mid' }),
    banner('blank', { image: ' ' }), null];

test('visible top banners follow admin order and newest-first ties', () => {
    const slides = topBanners([...hidden, banner('late', { sortOrder: 2 }),
        banner('older', { createdAt: '2026-07-04' }), banner('bloom', { createdAt: '2026-12-20' })]);
    assert.deepEqual(slides.map(b => b.id), ['bloom', 'older', 'late']);
    assert.deepEqual(topBanners({}), []);
    for (const link of ['javascript:alert(1)', '//example.org', '/\\example.org', '  ', 'data:text/html,test'])
        assert.equal(topBanners([banner('a', { link })])[0].link, '');
});

test('homepage renders admin images, optional links and dynamic controls with local fallback', async () => {
    const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
        optimizeDeps: { noDiscovery: true }, esbuild: { jsx: 'automatic' } });
    try {
        const { default: Promo } = await server.ssrLoadModule('/src/components/home/PromoBanners.jsx');
        function render(feed) {
            const client = new QueryClient();
            client.setQueryData(['banners'], feed);
            return renderToStaticMarkup(h(QueryClientProvider, { client }, h(MemoryRouter, null, h(Promo))));
        }
        const single = render([...hidden, banner('bloom')]);
        assert.match(single, /src="\/bloom.jpg"/);
        assert.doesNotMatch(single, /<a |<button|muna-grocery|hidden.jpg|middle.jpg/);
        const many = render([banner('one'), banner('two', { link: '/daily-market' }),
            banner('three', { link: 'https://example.org/shop' }), banner('four')]);
        assert.match(many, /href="\/daily-market"/);
        assert.match(many, /href="https:\/\/example.org\/shop"/);
        assert.equal(many.match(/<button/g).length, 4);
        assert.equal(render(hidden).match(/href="\/all-stores"/g).length, 3);
    } finally { await server.close(); }
});
