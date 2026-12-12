// Isometric diagram: hovering or focusing a step highlights its part of the diagram
// (opacity 1 against 0.35 for the rest).
export function init(el: HTMLElement): void {
  const section = el.closest('section') ?? document;
  const steps = [...section.querySelectorAll<HTMLElement>('.iso-step')];
  const parts = [...el.querySelectorAll<SVGElement | HTMLElement>('[data-part]')];
  let active: HTMLElement | null = null;
  const show = (step: HTMLElement | null) => {
    active = step;
    const on = step ? (step.dataset.parts ?? '').split(/\s+/) : null;
    for (const p of parts) p.style.opacity = !on || on.includes(p.dataset.part ?? '') ? '' : '0.35';
    steps.forEach((s) => s.classList.toggle('is-active', s === step));
  };
  for (const s of steps) {
    s.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(s); });
    s.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && document.activeElement !== s) show(null); });
    s.addEventListener('focus', () => show(s));
    s.addEventListener('blur', () => { if (active === s) show(null); });
  }
}
