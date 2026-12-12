// Sun and moon as the same structure: a start point plus 8 cubic Bézier segments.
// Shared by the server render (initial icon) and the client morph.
type Pt = [number, number];
const K = (4 / 3) * Math.tan(Math.PI / 16); // cubic handle length for a 45° arc, per unit radius

function arcSegments(cx: number, cy: number, r: number, a0: number, a1: number, n: number): Pt[] {
  // returns [c1, c2, end] * n for an arc from a0 to a1 (radians), split in n pieces
  const out: Pt[] = [];
  const step = (a1 - a0) / n;
  const k = (4 / 3) * Math.tan(step / 4) * r;
  for (let i = 0; i < n; i++) {
    const s = a0 + i * step, e = s + step;
    out.push(
      [cx + r * Math.cos(s) - k * Math.sin(s), cy + r * Math.sin(s) + k * Math.cos(s)],
      [cx + r * Math.cos(e) + k * Math.sin(e), cy + r * Math.sin(e) - k * Math.cos(e)],
      [cx + r * Math.cos(e), cy + r * Math.sin(e)],
    );
  }
  return out;
}

/** Sun: a circle of radius 4 at the centre, as 8 segments. */
export function sunPoints(): Pt[] {
  const start: Pt = [12 + 4, 12];
  void K;
  return [start, ...arcSegments(12, 12, 4, 0, Math.PI * 2, 8)];
}

/** Moon: a crescent. Outer circle r 9 at (12,12), cut by a circle r 7 at (16.5, 7.5). */
export function moonPoints(): Pt[] {
  const [ax, ay, ar] = [12, 12, 9];
  const [bx, by, br] = [16.5, 7.5, 7];
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
  const a = (ar * ar - br * br + d * d) / (2 * d);
  const h = Math.sqrt(ar * ar - a * a);
  const mx = ax + (a * dx) / d, my = ay + (a * dy) / d;
  const p1: Pt = [mx + (h * dy) / d, my - (h * dx) / d];
  const p2: Pt = [mx - (h * dy) / d, my + (h * dx) / d];
  const angA = (p: Pt) => Math.atan2(p[1] - ay, p[0] - ax);
  const angB = (p: Pt) => Math.atan2(p[1] - by, p[0] - bx);
  // Outer arc the long way round from p2 to p1, then the inner arc back from p1 to p2.
  let o0 = angA(p2), o1 = angA(p1);
  if (o1 <= o0) o1 += Math.PI * 2;
  let i0 = angB(p1), i1 = angB(p2);
  if (i1 >= i0) i1 -= Math.PI * 2;
  return [p2, ...arcSegments(ax, ay, ar, o0, o1, 4), ...arcSegments(bx, by, br, i0, i1, 4)];
}

export function toPath(pts: Pt[]): string {
  const f = (n: number) => n.toFixed(2);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i += 3) {
    d += `C${f(pts[i][0])} ${f(pts[i][1])} ${f(pts[i + 1][0])} ${f(pts[i + 1][1])} ${f(pts[i + 2][0])} ${f(pts[i + 2][1])}`;
  }
  return d + 'Z';
}

export function mix(a: Pt[], b: Pt[], t: number): Pt[] {
  return a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t]);
}
