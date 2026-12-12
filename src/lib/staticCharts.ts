// Build-time SVG charts: the static states and posters of the 3D data exhibits.
import { dropPoints, sessions, totalHours } from './data';

/** Small deterministic PRNG so the static scatter is identical on every build. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Rayleigh radius with the given mean: sigma = mean / 1.2533. */
export const rayleigh = (mean: number, u: number): number => (mean / 1.2533) * Math.sqrt(-2 * Math.log(1 - u));

/** Top view of the landing scatter for one release height (the drop instrument's static state). */
export function scatterSvg(height = 5, n = 40): string {
  const p = dropPoints.find((d) => d.height === height)!;
  const rnd = mulberry32(height * 977);
  const R = 7; // metres shown from centre
  const S = 200 / R;
  let rings = '';
  for (let r = 1; r <= 6; r++) rings += `<circle cx="210" cy="210" r="${(r * S).toFixed(1)}" class="ch-ring"/>`;
  let dots = '';
  for (let i = 0; i < n; i++) {
    const rr = rayleigh(p.error, rnd()), a = rnd() * Math.PI * 2;
    dots += `<circle cx="${(210 + Math.cos(a) * rr * S).toFixed(1)}" cy="${(210 + Math.sin(a) * rr * S).toFixed(1)}" r="3.2" class="ch-dot"/>`;
  }
  const mean = `<circle cx="210" cy="210" r="${(p.error * S).toFixed(1)}" class="ch-mean"/>`;
  return `<svg viewBox="0 0 420 420" role="img" aria-label="Top view: 40 simulated landing points scattered around the target for a ${height} m release, mean distance ${p.error} m, with rings every 1 m." class="ch-scatter">${rings}${mean}<path d="M200 210h20M210 200v20" class="ch-target"/>${dots}<text x="210" y="${(210 - 6 * S - 6).toFixed(1)}" class="ch-t" text-anchor="middle">6 m</text></svg>`;
}

/** Line chart of all 8 measured points; `current` is highlighted. */
export function dropLineSvg(current = 5): string {
  const W = 340, H = 240, L = 44, B = 40, T = 14, Rm = 12;
  const x = (h: number) => L + (h / 16) * (W - L - Rm);
  const y = (e: number) => H - B - (e / 6) * (H - B - T);
  let grid = '';
  for (let e = 0; e <= 6; e += 2) grid += `<line x1="${L}" x2="${W - Rm}" y1="${y(e)}" y2="${y(e)}" class="ch-grid"/><text x="${L - 8}" y="${y(e) + 4}" text-anchor="end" class="ch-t">${e}</text>`;
  for (const h of [1, 5, 9, 13]) grid += `<text x="${x(h)}" y="${H - B + 18}" text-anchor="middle" class="ch-t">${h}</text>`;
  const line = dropPoints.map((d, i) => `${i ? 'L' : 'M'}${x(d.height).toFixed(1)} ${y(d.error).toFixed(1)}`).join('');
  const dots = dropPoints.map((d) => `<circle cx="${x(d.height).toFixed(1)}" cy="${y(d.error).toFixed(1)}" r="${d.height === current ? 7 : 4}" class="${d.height === current ? 'ch-pt is-current' : 'ch-pt'}" data-h="${d.height}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="ch-line" role="img" aria-label="Line chart: mean drop error rises from 0.6 m at a 1 m release height to 5.8 m at 15 m.">${grid}<path d="${line}" class="ch-path"/>${dots}<text x="${(L + W - Rm) / 2}" y="${H - 4}" text-anchor="middle" class="ch-t">Release height (m)</text><text transform="translate(12 ${(H - B + T) / 2}) rotate(-90)" text-anchor="middle" class="ch-t">Mean drop error (m)</text></svg>`;
}

/** 2D session timeline: the skyline's poster and no-WebGL fallback. */
export function skylineSvg(): string {
  const W = 1000, H = 300, L = 70, Rm = 20, T = 20, B = 50;
  const t0 = Date.parse('2024-08-01'), t1 = Date.parse('2025-09-01');
  const x = (d: string) => L + ((Date.parse(d) - t0) / (t1 - t0)) * (W - L - Rm);
  const rowY = { aarav: 120, abhinav: 230 };
  const sc = 30; // px per hour
  let bars = '';
  for (const s of sessions) {
    const cx = x(s.date);
    bars += `<rect x="${(cx - 2.5).toFixed(1)}" y="${rowY.aarav - s.aarav * sc}" width="5" height="${s.aarav * sc}" class="sk-bar"/>`;
    bars += `<rect x="${(cx - 2.5).toFixed(1)}" y="${rowY.abhinav - s.abhinav * sc}" width="5" height="${s.abhinav * sc}" class="sk-bar"/>`;
  }
  let ticks = '';
  const months = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
  months.forEach((m, i) => {
    const d = new Date(Date.UTC(2024, 7 + i, 1)).toISOString().slice(0, 10);
    const tx = x(d);
    ticks += `<line x1="${tx.toFixed(1)}" x2="${tx.toFixed(1)}" y1="${T}" y2="${H - B + 6}" class="ch-grid"/><text x="${(tx + 4).toFixed(1)}" y="${H - B + 22}" class="ch-t">${m}</text>`;
  });
  ticks += `<text x="${x('2024-08-01') + 4}" y="${H - B + 40}" class="ch-t">2024</text><text x="${x('2025-01-01') + 4}" y="${H - B + 40}" class="ch-t">2025</text>`;
  const rows = `<line x1="${L}" x2="${W - Rm}" y1="${rowY.aarav}" y2="${rowY.aarav}" class="ch-axis"/><line x1="${L}" x2="${W - Rm}" y1="${rowY.abhinav}" y2="${rowY.abhinav}" class="ch-axis"/><text x="${L - 8}" y="${rowY.aarav}" text-anchor="end" class="ch-t">Aarav</text><text x="${L - 8}" y="${rowY.abhinav}" text-anchor="end" class="ch-t">Abhinav</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="ch-skyline" role="img" aria-label="Timeline of ${sessions.length} work sessions from August 2024 to August 2025, one to three hours each for Aarav and for Abhinav, ${totalHours} hours in total.">${ticks}${rows}${bars}</svg>`;
}
