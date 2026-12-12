// Sticky header: shrink + glass after 80px, hide on scroll down after 400px, show on scroll up.
// Scroll progress bar and the back-to-top button live here too (one scroll listener).
import { reducedMotion } from './util';

export function initHeader(): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  const bar = document.querySelector<HTMLElement>('[data-scroll-progress]');
  const toTop = document.querySelector<HTMLButtonElement>('[data-to-top]');
  if (!header) return;
  let lastY = window.scrollY;
  let ticking = false;

  const pinned = () =>
    document.body.classList.contains('menu-open') ||
    document.body.classList.contains('search-open') ||
    header.contains(document.activeElement);

  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const docH = document.documentElement.scrollHeight;
    const condensed = y > 80;
    header.classList.toggle('is-condensed', condensed);
    header.classList.toggle('is-glass', condensed);
    let hidden = false;
    if (!reducedMotion() && !pinned() && y > 400 && y > lastY + 2) hidden = true;
    else if (y < lastY - 2 || y <= 400 || pinned()) hidden = false;
    else hidden = header.classList.contains('is-hidden');
    header.classList.toggle('is-hidden', hidden);
    lastY = y;

    if (bar) {
      const long = docH > vh * 2;
      bar.hidden = !long;
      if (long) bar.style.transform = `scaleX(${Math.min(1, y / Math.max(1, docH - vh)).toFixed(4)})`;
      bar.classList.toggle('is-condensed', condensed);
      bar.classList.toggle('is-hidden-with-header', hidden);
    }
    if (toTop) {
      const show = y > vh * 2;
      toTop.hidden = !show;
      document.body.classList.toggle('to-top-visible', show);
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'));
  update();

  toTop?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    const main = document.getElementById('main');
    window.setTimeout(() => main?.focus({ preventScroll: true }), reducedMotion() ? 0 : 400);
  });

  // ⌘K on Apple platforms, Ctrl K elsewhere.
  const apple = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  for (const k of document.querySelectorAll('[data-kbd-hint]')) k.textContent = apple ? '⌘K' : 'Ctrl K';
}
