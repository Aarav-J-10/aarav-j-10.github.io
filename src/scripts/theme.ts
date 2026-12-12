// Theme toggle: stored in localStorage `sr-theme`; follows the system until the visitor chooses.
import { sunPoints, moonPoints, toPath, mix } from '../lib/themeIcon';
import { reducedMotion, store } from './util';

const SUN = sunPoints();
const MOON = moonPoints();

function apply(theme: 'light' | 'dark', animate: boolean): void {
  document.documentElement.dataset.theme = theme;
  // Dark theme shows the sun (the action), light theme shows the moon.
  const target = theme === 'light' ? 1 : 0;
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]')) {
    btn.setAttribute('aria-pressed', String(theme === 'light'));
    btn.setAttribute('aria-label', theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    const body = btn.querySelector<SVGPathElement>('.theme-body');
    if (!body) continue;
    const from = Number(body.dataset.t ?? (target ? 0 : 1));
    body.dataset.t = String(target);
    if (!animate || reducedMotion() || from === target) { body.setAttribute('d', toPath(target ? MOON : SUN)); continue; }
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 240);
      const e = 1 - Math.pow(1 - k, 3);
      const t = from + (target - from) * e;
      body.setAttribute('d', toPath(mix(SUN, MOON, t)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  document.dispatchEvent(new CustomEvent('sr:theme', { detail: theme }));
}

export function initTheme(): void {
  const current = (document.documentElement.dataset.theme as 'light' | 'dark') || 'dark';
  apply(current, false);
  document.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest('[data-theme-toggle]');
    if (!btn) return;
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    store.set('sr-theme', next);
    apply(next, true);
  });
  // Until the visitor chooses, follow the system setting live.
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    const stored = store.get('sr-theme');
    if (stored !== 'light' && stored !== 'dark') apply(e.matches ? 'light' : 'dark', true);
  });
}
