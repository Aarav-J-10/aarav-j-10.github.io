// Holographic CREST card: tilt up to 8° and a foil angle that follow the pointer. On touch, device
// orientation is used only if it already works without asking; otherwise a 12s sheen loop runs
// while the card is on screen. Reduced motion: a flat card with a fixed foil angle.
import { reducedMotion, hoverCapable } from '../scripts/util';

export function init(card: HTMLElement): void {
  if (reducedMotion()) return;
  const inner = card.querySelector<HTMLElement>('.holo-inner');
  if (!inner) return;
  const setFromUnit = (ux: number, uy: number) => {
    // ux, uy in [-1, 1]
    inner.style.setProperty('--ry', `${(ux * 8).toFixed(2)}deg`);
    inner.style.setProperty('--rx', `${(-uy * 8).toFixed(2)}deg`);
    card.style.setProperty('--fa', `${(210 + ux * 90 + uy * 40).toFixed(1)}deg`);
    card.style.setProperty('--fx', `${(50 + ux * 30).toFixed(1)}%`);
    card.style.setProperty('--fy', `${(50 + uy * 30).toFixed(1)}%`);
    card.style.setProperty('--sx', `${(50 + ux * 50).toFixed(1)}%`);
    card.style.setProperty('--sy', `${(50 + uy * 50).toFixed(1)}%`);
  };

  if (hoverCapable()) {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      setFromUnit(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
      card.classList.add('is-live');
    });
    card.addEventListener('pointerleave', () => { setFromUnit(0, 0); card.classList.remove('is-live'); });
    return;
  }

  // Touch: sheen loop by default, paused off-screen.
  card.classList.add('is-sheen');
  new IntersectionObserver(([e]) => card.classList.toggle('is-paused', !e.isIntersecting)).observe(card);
  // Device orientation only if events already arrive (Android, or iOS with permission granted earlier).
  // We never call DeviceOrientationEvent.requestPermission(), so nothing ever prompts.
  let got = false;
  const onOrient = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    if (!got) { got = true; card.classList.remove('is-sheen'); card.classList.add('is-live'); }
    const ux = Math.max(-1, Math.min(1, e.gamma / 30));
    const uy = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
    setFromUnit(ux, uy);
  };
  window.addEventListener('deviceorientation', onOrient, { passive: true });
  window.setTimeout(() => { if (!got) window.removeEventListener('deviceorientation', onOrient); }, 1500);
}
