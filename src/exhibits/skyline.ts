// Loader for "231 hours, session by session".
import { gate3d, progressBar, tableToggle } from './gate3d';
import type { Session } from '../three/charts';

export function init(root: HTMLElement): void {
  tableToggle(root);
  const sessions = JSON.parse(root.dataset.sessions || '[]') as Session[];
  const phases = JSON.parse(root.dataset.phases || '[]') as { from: string; to: string; label: string }[];
  const total = Number(root.dataset.total) || 0;
  gate3d(root, async () => {
    const bar = progressBar(root);
    bar(0.3);
    const { mountSkyline } = await import('../three/charts');
    bar(1);
    mountSkyline(root, sessions, phases, total);
  });
}
