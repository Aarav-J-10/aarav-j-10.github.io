// Split-flap proof bar: characters flip through A-Z and 0-9 to their final value over ~900ms
// (40ms per flip), the first time the bar is 50% in view. Never repeats.
import { reducedMotion } from '../scripts/util';

const SEQ = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789./';
const FLIPS = 22; // 22 x 40ms ≈ 900ms
const STEP = 40;

type Cell = { el: HTMLElement; ch: string; target: number; start: number; shown: number; top: HTMLElement; bottom: HTMLElement; ft: HTMLElement; fb: HTMLElement };

function charEl(c: string): { root: HTMLElement; parts: HTMLElement[] } {
  const root = document.createElement('span');
  root.className = 'flap-ch';
  const parts = ['top', 'bottom', 'flip-top', 'flip-bottom'].map((cls) => {
    const s = document.createElement('span');
    s.className = cls;
    const i = document.createElement('i');
    i.textContent = c;
    s.append(i);
    root.append(s);
    return i;
  });
  return { root, parts };
}

export function init(el: HTMLElement): void {
  if (reducedMotion()) return;
  const cells: Cell[] = [];
  for (const flap of el.querySelectorAll<HTMLElement>('.flap')) {
    const value = flap.dataset.value ?? flap.textContent ?? '';
    flap.replaceChildren();
    for (const word of value.split(' ')) {
      const w = document.createElement('span');
      w.className = 'flap-word';
      for (const c of word) {
        // flip through SEQ, then land on the character as written (keeps 'h', 'm' and ',')
        const target = Math.max(0, SEQ.indexOf(c.toUpperCase()));
        const { root, parts } = charEl(c);
        w.append(root);
        const start = (target - FLIPS + SEQ.length * 4) % SEQ.length;
        cells.push({ el: root, ch: c, target, start, shown: target, top: parts[0], bottom: parts[1], ft: parts[2], fb: parts[3] });
      }
      flap.append(w);
    }
  }
  const show = (c: Cell, ch: string) => { c.top.textContent = c.bottom.textContent = c.ft.textContent = c.fb.textContent = ch; };
  const set = (c: Cell, i: number) => {
    const prev = SEQ[c.shown], next = SEQ[i];
    c.ft.textContent = prev; c.bottom.textContent = prev;
    c.top.textContent = next; c.fb.textContent = next;
    c.el.classList.remove('is-flipping');
    void c.el.offsetWidth;
    c.el.classList.add('is-flipping');
    c.shown = i;
  };
  const run = () => {
    for (const c of cells) { c.shown = c.start; show(c, SEQ[c.start]); }
    const t0 = performance.now();
    let lastStep = 0;
    const tick = (now: number) => {
      const step = Math.min(FLIPS, Math.floor((now - t0) / STEP));
      if (step !== lastStep) {
        lastStep = step;
        for (const c of cells) set(c, (c.start + step) % SEQ.length);
      }
      if (step < FLIPS) requestAnimationFrame(tick);
      // at rest all four halves (including the flaps) show the final character
      else window.setTimeout(() => cells.forEach((c) => { c.el.classList.remove('is-flipping'); show(c, c.ch); }), STEP * 2);
    };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); run(); }
  }, { threshold: 0.5 });
  io.observe(el);
}
