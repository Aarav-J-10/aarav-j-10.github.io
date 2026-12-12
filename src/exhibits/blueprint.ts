// Blueprint hotspots: each numbered button opens its callout. One open at a time; Esc closes.
export function init(el: HTMLElement): void {
  const fig = el.closest('figure') ?? el;
  const spots = [...el.querySelectorAll<HTMLButtonElement>('[data-spot]')];
  const close = () => {
    spots.forEach((s) => s.setAttribute('aria-expanded', 'false'));
    fig.querySelectorAll<HTMLElement>('[data-callout]').forEach((c) => (c.hidden = true));
  };
  for (const s of spots) {
    s.addEventListener('click', () => {
      const open = s.getAttribute('aria-expanded') === 'true';
      close();
      if (open) return;
      s.setAttribute('aria-expanded', 'true');
      const c = fig.querySelector<HTMLElement>(`[data-callout="${s.dataset.spot}"]`);
      if (c) c.hidden = false;
    });
  }
  fig.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key !== 'Escape') return;
    const open = spots.find((s) => s.getAttribute('aria-expanded') === 'true');
    close();
    open?.focus();
  });
}
