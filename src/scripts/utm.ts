// First-touch attribution per session (sessionStorage `sr-utm`). The visible URL is never rewritten.
import { store } from './util';

const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref'] as const;
export type Utm = Partial<Record<(typeof KEYS)[number] | 'referrer' | 'landing_page', string>>;

export function readUtm(): Utm {
  try { return JSON.parse(store.get('sr-utm', 'session') || '{}'); } catch { return {}; }
}

export function initUtm(): void {
  if (!store.get('sr-utm', 'session')) {
    const params = new URLSearchParams(location.search);
    const data: Utm = {};
    for (const k of KEYS) { const v = params.get(k); if (v) data[k] = v.slice(0, 200); }
    if (document.referrer) {
      try { const r = new URL(document.referrer); if (r.host !== location.host) data.referrer = `${r.origin}${r.pathname}`; } catch { /* ignore */ }
    }
    data.landing_page = location.pathname;
    store.set('sr-utm', JSON.stringify(data), 'session');
  }
  // Plausible (cookieless) page view with the first-touch values as custom props.
  const w = window as unknown as { plausible?: (e: string, o?: unknown) => void };
  if (typeof w.plausible === 'function') {
    const props: Record<string, string> = {};
    for (const [k, v] of Object.entries(readUtm())) if (v && k !== 'referrer') props[k] = v;
    w.plausible('pageview', { props });
  }
}
