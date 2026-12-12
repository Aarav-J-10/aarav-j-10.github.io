// Loader for "Hold the drone". The model buttons swap the poster photo before 3D loads.
import { gate3d, progressBar } from './gate3d';

export function init(root: HTMLElement): void {
  // before (or without) 3D: the model choice swaps the poster photo and the part list
  const posters = root.querySelectorAll<HTMLElement>('[data-model-poster]');
  const pre = (e: Event) => {
    if (root.dataset.ready) return;
    const m = (e.currentTarget as HTMLElement).dataset.model ?? 'delivery';
    posters.forEach((p) => { p.style.display = p.dataset.modelPoster === (m === 'scout' ? 'scout' : 'delivery') ? '' : 'none'; });
    root.querySelectorAll<HTMLElement>('[data-model]').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
  };
  root.querySelectorAll<HTMLElement>('[data-model]').forEach((b) => b.addEventListener('click', pre));
  gate3d(root, async () => {
    const { mountViewer } = await import('../three/viewer');
    await mountViewer(root, progressBar(root));
    root.dataset.ready = '1';
    root.querySelectorAll<HTMLElement>('[data-model]').forEach((b) => b.removeEventListener('click', pre));
  });
}
