export const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const hoverCapable = (): boolean => matchMedia('(hover: hover) and (pointer: fine)').matches;

export const store = {
  get(k: string, area: 'local' | 'session' = 'local'): string | null {
    try { return (area === 'local' ? localStorage : sessionStorage).getItem(k); } catch { return null; }
  },
  set(k: string, v: string, area: 'local' | 'session' = 'local'): void {
    try { (area === 'local' ? localStorage : sessionStorage).setItem(k, v); } catch { /* storage may be off */ }
  },
  remove(k: string, area: 'local' | 'session' = 'local'): void {
    try { (area === 'local' ? localStorage : sessionStorage).removeItem(k); } catch { /* ignore */ }
  },
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
}
/** Keeps Tab inside `root`. Returns a function that removes the trap. */
export function trapFocus(root: HTMLElement): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const list = focusables(root);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  root.addEventListener('keydown', onKey);
  return () => root.removeEventListener('keydown', onKey);
}

let locks = 0;
export function lockScroll(on: boolean): void {
  locks = Math.max(0, locks + (on ? 1 : -1));
  document.body.classList.toggle('scroll-locked', locks > 0);
}

export const isApple = (): boolean => /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

/** Slow connection or data saver: skip WebGL exhibits and show their posters. */
export function slowConnection(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!c) return false;
  return Boolean(c.saveData) || /(^|-)(2g|3g)$/.test(c.effectiveType ?? '');
}

export function announce(el: HTMLElement | null, text: string): void {
  if (!el) return;
  el.textContent = '';
  window.setTimeout(() => { el.textContent = text; }, 30);
}
