// FAQ: #faq-<slug> deep links open the right item; one open at a time on mobile only.
export function initFaq(): void {
  const items = [...document.querySelectorAll<HTMLDetailsElement>('details.faq-item')];
  if (!items.length) return;
  const openFromHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id.startsWith('faq-')) return;
    const d = document.getElementById(id);
    if (d instanceof HTMLDetailsElement) { d.open = true; d.querySelector('summary')?.focus({ preventScroll: true }); }
  };
  openFromHash();
  window.addEventListener('hashchange', openFromHash);
  const mobile = matchMedia('(max-width: 759.98px)');
  for (const d of items) {
    d.addEventListener('toggle', () => {
      if (d.open && mobile.matches) for (const o of items) if (o !== d) o.open = false;
    });
  }
}
