// @ts-check
import { defineConfig } from 'astro/config';
import pagefind from 'astro-pagefind';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// The production domain is still a TODO (MASTER_PROMPT Part M). Set SITE_URL when it exists;
// until then canonical, Open Graph and JSON-LD URLs use a reserved .example placeholder.
const SITE_URL = process.env.SITE_URL || 'https://skyrelief-sentinel.example';

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'auto' },
  compressHTML: true,
  prefetch: false,
  integrations: [pagefind()],
  image: { responsiveStyles: false },
  vite: {
    build: { target: 'es2022', assetsInlineLimit: 2048 },
    // The Draco decoder comes from jsDelivr for exactly the pinned three.js version.
    define: { __THREE_VERSION__: JSON.stringify(pkg.dependencies.three) },
    // three.js is only ever reached through dynamic import(), so it lands in its own chunk.
    optimizeDeps: { include: ['three'] },
  },
});
