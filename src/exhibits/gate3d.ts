// Shared gate for the 3D exhibits: no WebGL, data saver or a 2g/3g connection keeps the poster
// (with "Load 3D anyway" for slow connections). Everything heavy is imported only after the gate.
import { slowConnection } from '../scripts/util';

export function gate3d(root: HTMLElement, start: () => Promise<void>): void {
  const off = root.querySelector<HTMLElement>('[data-off]');
  const anyway = root.querySelector<HTMLButtonElement>('[data-load-anyway]');
  const controls = root.querySelector<HTMLElement>('[data-controls]');
  const hasGL = (() => {
    try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
  })();
  if (!hasGL) { controls?.setAttribute('hidden', ''); return; }
  const run = () => {
    if (off) off.hidden = true;
    start().catch((err) => {
      console.error('[3d]', err);
      root.querySelector<HTMLElement>('[data-gl]')?.setAttribute('hidden', '');
      root.querySelector<HTMLElement>('[data-poster]')?.removeAttribute('hidden');
    });
  };
  if (slowConnection()) {
    if (off) off.hidden = false;
    anyway?.addEventListener('click', run, { once: true });
    return;
  }
  run();
}

export function progressBar(root: HTMLElement): (f: number) => void {
  const bar = root.querySelector<HTMLElement>('[data-progress]');
  return (f) => { if (bar) bar.style.inlineSize = `${Math.round(Math.min(1, Math.max(0, f)) * 100)}%`; };
}

/** "Show as table" toggle. Works without loading any 3D. */
export function tableToggle(root: HTMLElement): void {
  const btn = root.querySelector<HTMLButtonElement>('[data-table-toggle]');
  const table = root.querySelector<HTMLElement>('[data-table]');
  if (!btn || !table) return;
  btn.addEventListener('click', () => {
    const open = table.classList.toggle('is-collapsed') === false;
    btn.setAttribute('aria-pressed', String(open));
    btn.textContent = open ? 'Hide table' : 'Show as table';
  });
}
