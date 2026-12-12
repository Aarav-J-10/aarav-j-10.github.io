import type { APIRoute } from 'astro';
import { SITE_URL, BUILD_DATE } from '../lib/site';

const PAGES = ['/', '/evidence', '/technology', '/partners', '/press-kit', '/privacy'];

export const GET: APIRoute = () => {
  const lastmod = BUILD_DATE.toISOString().slice(0, 10);
  const urls = PAGES.map((p) => `  <url><loc>${SITE_URL}${p}</loc><lastmod>${lastmod}</lastmod></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
