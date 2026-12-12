// Loader for "Drop error in 3D". The height slider, readout and 2D line chart work without 3D.
import { gate3d, progressBar, tableToggle } from './gate3d';
import type { DropPoint, DropChart } from '../three/charts';

export function init(root: HTMLElement): void {
  const points = JSON.parse(root.dataset.points || '[]') as DropPoint[];
  const slider = root.querySelector<HTMLInputElement>('[data-height]');
  const readout = root.querySelector<HTMLElement>('[data-readout]');
  const line = root.querySelector<HTMLElement>('[data-line]');
  let chart: DropChart | null = null;
  tableToggle(root);
  const sync = () => {
    const i = Number(slider?.value ?? 2);
    const p = points[i];
    if (!p) return;
    slider?.setAttribute('aria-valuetext', `${p.height} m`);
    if (readout) readout.textContent = `Release height ${p.height} m, mean drop error ${p.error} m`;
    line?.querySelectorAll<SVGElement>('.ch-pt').forEach((c) => {
      const on = Number(c.dataset.h) === p.height;
      c.classList.toggle('is-current', on);
      c.setAttribute('r', on ? '7' : '4');
    });
    chart?.setHeight(i);
  };
  slider?.addEventListener('input', sync);
  sync();
  gate3d(root, async () => {
    const bar = progressBar(root);
    bar(0.3);
    const { mountDropChart } = await import('../three/charts');
    bar(1);
    chart = mountDropChart(root, points, Number(slider?.value ?? 2));
  });
}
