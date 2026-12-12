// Lazy loader for exhibits: each [data-exhibit] element loads its module when it comes within
// its margin of the viewport (default 200px; the 3D exhibits use 600px). Until then the static
// state (poster image, final values) is what's on the page.
type Mod = { init(el: HTMLElement): void | Promise<void> };
const LOADERS: Record<string, () => Promise<Mod>> = {
  lens: () => import('../exhibits/lens'),
  kinetic: () => import('../exhibits/kinetic'),
  splitflap: () => import('../exhibits/splitflap'),
  iso: () => import('../exhibits/iso'),
  sim: () => import('../exhibits/sim'),
  blueprint: () => import('../exhibits/blueprint'),
  viewer: () => import('../exhibits/viewer'),
  drop: () => import('../exhibits/drop'),
  skyline: () => import('../exhibits/skyline'),
  halftone: () => import('../exhibits/halftone'),
  holo: () => import('../exhibits/holo'),
  form: () => import('../exhibits/form'),
  evidence: () => import('../exhibits/evidence'),
  lightbox: () => import('../exhibits/lightbox'),
};

export function initExhibits(): void {
  const els = [...document.querySelectorAll<HTMLElement>('[data-exhibit]')];
  const start = (el: HTMLElement) => {
    if (el.dataset.exhibitStarted) return;
    el.dataset.exhibitStarted = '1';
    const name = el.dataset.exhibit!;
    const load = LOADERS[name];
    if (!load) return;
    load().then((m) => m.init(el)).catch((err) => console.error(`[exhibit ${name}]`, err));
  };
  const byMargin = new Map<string, HTMLElement[]>();
  for (const el of els) {
    if (el.dataset.eager !== undefined) { start(el); continue; }
    const m = el.dataset.margin || '200px';
    byMargin.set(m, [...(byMargin.get(m) || []), el]);
  }
  if (!('IntersectionObserver' in window)) { els.forEach(start); return; }
  for (const [margin, list] of byMargin) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); start(e.target as HTMLElement); }
    }, { rootMargin: `${margin} 0px` });
    list.forEach((el) => io.observe(el));
  }
}

/** CSS-only animations pause when off-screen (the partner band's moving mesh). */
export function pauseOffscreen(): void {
  const els = document.querySelectorAll<HTMLElement>('.mesh-band');
  if (!els.length || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle('is-paused', !e.isIntersecting);
  });
  els.forEach((el) => { el.classList.add('is-paused'); io.observe(el); });
}
