// Kinetic h1: each word rises 12px and resolves its weight 300 -> 800 once (700ms, 60ms stagger).
// On desktop, letters within 120px of the pointer widen from wdth 118 to 125.
import { reducedMotion, hoverCapable } from '../scripts/util';

export function init(el: HTMLElement): void {
  const original = (el.textContent ?? '').trim();
  if (!original || reducedMotion()) return;

  const sr = document.createElement('span');
  sr.className = 'visually-hidden';
  sr.textContent = original;
  const vis = document.createElement('span');
  vis.setAttribute('aria-hidden', 'true');
  const words = original.split(/\s+/);
  const chars: HTMLElement[] = [];
  words.forEach((w, i) => {
    const ws = document.createElement('span');
    ws.className = 'k-word';
    ws.style.setProperty('--i', String(i));
    for (const c of w) {
      const cs = document.createElement('span');
      cs.className = 'k-char';
      cs.textContent = c;
      ws.append(cs);
      chars.push(cs);
    }
    vis.append(ws);
    if (i < words.length - 1) vis.append(' ');
  });
  el.replaceChildren(sr, vis);
  el.classList.add('is-animating');
  const last = vis.lastElementChild;
  last?.addEventListener('animationend', () => el.classList.remove('is-animating'), { once: true });
  window.setTimeout(() => el.classList.remove('is-animating'), 700 + words.length * 60 + 200);

  // Browser translation rewrites text nodes; give it the plain sentence back.
  const restore = () => {
    if (/\btranslated-(ltr|rtl)\b/.test(document.documentElement.className)) {
      el.textContent = original;
      window.removeEventListener('pointermove', onMove);
      mo.disconnect();
    }
  };
  const mo = new MutationObserver(restore);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'lang'] });

  let raf = 0, px = -1e4, py = -1e4;
  function frame() {
    raf = 0;
    for (const c of chars) {
      const r = c.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py);
      c.style.setProperty('--w', d < 120 ? `${118 + 7 * (1 - d / 120)}%` : '118%');
    }
  }
  let near = false;
  function onMove(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const inBand = e.clientY > r.top - 140 && e.clientY < r.bottom + 140;
    if (!inBand && !near) return;
    near = inBand;
    px = inBand ? e.clientX : -1e4;
    py = inBand ? e.clientY : -1e4;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  if (hoverCapable()) window.addEventListener('pointermove', onMove, { passive: true });
}
