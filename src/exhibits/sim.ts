// Mission simulator: release only if approval is valid, frame age <= 250 ms, no person in the circle,
// speed <= 0.5 m/s and height between 3 and 8 m. The ABORT state flickers once on entry.
import { reducedMotion } from '../scripts/util';

export function init(el: HTMLElement): void {
  const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
  const approval = q<HTMLInputElement>('[data-k="approval"]');
  const age = q<HTMLInputElement>('[data-k="age"]');
  const person = q<HTMLInputElement>('[data-k="person"]');
  const speed = q<HTMLInputElement>('[data-k="speed"]');
  const height = q<HTMLInputElement>('[data-k="height"]');
  const out = (k: string) => el.querySelector<HTMLElement>(`[data-out="${k}"]`)!;
  const readout = q<HTMLElement>('[data-readout]');
  const state = q<HTMLElement>('[data-state]');
  const fails = q<HTMLUListElement>('[data-fails]');

  // The visible readout updates on every slider step; screen readers get one debounced summary.
  readout.removeAttribute('role');
  readout.removeAttribute('aria-live');
  const live = document.createElement('p');
  live.className = 'visually-hidden';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  readout.after(live);
  let liveTimer = 0;
  let wasGo: boolean | null = null;

  const fmt = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 1 });
  function update() {
    const a = approval.checked, ms = Number(age.value), p = person.checked, v = Number(speed.value), h = Number(height.value);
    out('approval').textContent = a ? 'valid' : 'expired';
    out('person').textContent = p ? 'yes' : 'no';
    out('age').textContent = `${ms} ms`;
    out('speed').textContent = `${fmt(v)} m/s`;
    out('height').textContent = `${h} m`;
    age.setAttribute('aria-valuetext', `${ms} milliseconds`);
    speed.setAttribute('aria-valuetext', `${fmt(v)} metres per second`);
    height.setAttribute('aria-valuetext', `${h} metres`);

    const f: string[] = [];
    if (!a) f.push('Operator approval has expired.');
    if (ms > 250) f.push(`Frame is ${ms} ms old (limit 250 ms).`);
    if (p) f.push('A person is inside the drop circle.');
    if (v > 0.5) f.push(`Ground speed is ${fmt(v)} m/s (limit 0.5 m/s).`);
    if (h < 3 || h > 8) f.push(`Height is ${h} m (allowed 3 to 8 m).`);
    const go = f.length === 0;

    state.textContent = go ? 'RELEASE PERMITTED' : 'ABORT: PAYLOAD HELD';
    state.classList.toggle('is-go', go);
    state.classList.toggle('is-abort', !go);
    if (!go && wasGo !== false && wasGo !== null && !reducedMotion()) {
      state.classList.remove('is-flicker');
      void state.offsetWidth;
      state.classList.add('is-flicker');
    }
    wasGo = go;
    fails.replaceChildren(...f.map((t) => Object.assign(document.createElement('li'), { textContent: t })));

    window.clearTimeout(liveTimer);
    liveTimer = window.setTimeout(() => {
      live.textContent = go ? 'Release permitted.' : `Abort: payload held. ${f.join(' ')}`;
    }, 600);
  }
  el.addEventListener('input', update);
  el.addEventListener('change', update);
  update();
  live.textContent = '';
}
