// Mobile menu (below 960px): full-height sheet, focus trap, Esc, scroll lock, closes on link
// click and on resize above 960px.
import { trapFocus, lockScroll, focusables } from './util';

export function initMenu(): void {
  const btn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const sheet = document.querySelector<HTMLElement>('[data-menu-sheet]');
  if (!btn || !sheet) return;
  let release: (() => void) | null = null;
  let backdrop: HTMLDivElement | null = null;

  const open = () => {
    sheet.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('menu-open');
    lockScroll(true);
    backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.addEventListener('click', close);
    document.body.append(backdrop);
    release = trapFocus(sheet);
    focusables(sheet)[0]?.focus();
  };
  function close(restore = true) {
    if (sheet!.hidden) return;
    sheet!.hidden = true;
    btn!.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
    lockScroll(false);
    backdrop?.remove(); backdrop = null;
    release?.(); release = null;
    if (restore) btn!.focus();
  }
  btn.addEventListener('click', () => (sheet.hidden ? open() : close()));
  sheet.querySelector('[data-menu-close]')?.addEventListener('click', () => close());
  sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
  sheet.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a');
    if (a) close(false);
  });
  // Search opened from the sheet: close the sheet first.
  sheet.querySelectorAll('[data-search-open]').forEach((b) => b.addEventListener('click', () => close(false), { capture: true }));
  matchMedia('(min-width: 960px)').addEventListener('change', (e) => { if (e.matches) close(false); });
}
