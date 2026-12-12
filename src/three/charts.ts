// 3D data charts on the shared renderer: "Drop error in 3D" and "231 hours, session by session".
// Same orbit rules, keyboard and reduced-motion behaviour as the drone viewer.
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { register, requestRender, readTheme, Controls, presetPosition, disposeTree, type View, type Theme } from './core';
import { reducedMotion } from '../scripts/util';

type Preset = 'top' | 'front' | 'side' | 'three';
export interface DropPoint { height: number; error: number }
export interface Session { date: string; task: string; aarav: number; abhinav: number }

function label(text: string, cls = 'c3-label'): CSS2DObject {
  const el = document.createElement('span');
  el.className = cls;
  el.textContent = text;
  return new CSS2DObject(el);
}
function circle(r: number, y: number, seg = 96): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  return new THREE.BufferGeometry().setFromPoints(pts);
}
function lights(scene: THREE.Scene): void {
  const key = new THREE.DirectionalLight(0xffe6cc, 1.6);
  key.position.set(4, 10, 6);
  scene.add(key, new THREE.HemisphereLight(0xe4ecff, 0x2b2822, 1.1));
}
function common(root: HTMLElement) {
  const q = <T extends Element>(s: string) => root.querySelector<T>(s);
  return { frame: q<HTMLElement>('[data-frame]')!, host: q<HTMLElement>('[data-gl]')!, poster: q<HTMLElement>('[data-poster]')!, labels: q<HTMLElement>('[data-labels]')!, hint: q<HTMLElement>('[data-hint]') };
}

// =====================================================================================
// Drop error in 3D
// =====================================================================================
export interface DropChart { setHeight(i: number): void }

export function mountDropChart(root: HTMLElement, points: DropPoint[], initial: number): DropChart {
  const { frame, host, poster, labels, hint } = common(root);
  const camera = new THREE.PerspectiveCamera(35, frame.clientWidth / Math.max(1, frame.clientHeight), 0.1, 200);
  const css = new CSS2DRenderer({ element: labels });
  let theme: Theme = readTheme();
  let scene: THREE.Scene;
  let rings: THREE.LineLoop[] = [];
  let highlight: THREE.Mesh;
  let packages: THREE.InstancedMesh;
  let current = initial;
  let drop: { t: number; items: { x: number; z: number; T: number; delay: number; jx: number; jz: number }[]; h: number } | null = null;
  const N = 40, G = 9.81;
  const dummy = new THREE.Object3D();
  const maxH = Math.max(...points.map((p) => p.height));
  let view: View;
  const controls = new Controls(camera, {
    view: () => view, root, hint,
    onPreset: (n) => goPreset((['three', 'side', 'top'] as const)[n - 1] ?? 'three'),
    onReset: () => goPreset('three'),
  });
  controls.setDistanceLimits(30);
  controls.orbit.target.set(0, maxH * 0.4, 0);

  function build() {
    theme = readTheme();
    scene = new THREE.Scene();
    scene.background = theme.ground;
    lights(scene);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 96), new THREE.MeshStandardMaterial({ color: theme.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const lineMat = new THREE.LineBasicMaterial({ color: theme.grid });
    for (let r = 1; r <= 6; r++) scene.add(new THREE.LineLoop(circle(r, 0.01), lineMat));
    const inkMat = new THREE.LineBasicMaterial({ color: theme.ink });
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.4, 0.02, 0, 0.4, 0.02, 0, 0, 0.02, -0.4, 0, 0.02, 0.4], 3)), inkMat));
    // release line (dashed) up the middle
    const pole = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, maxH + 0.5, 0)]), new THREE.LineDashedMaterial({ color: theme.ink2, dashSize: 0.25, gapSize: 0.2 }));
    pole.computeLineDistances();
    scene.add(pole);
    // the cone: one ring per measured height, radius = measured mean error
    rings = points.map((p) => {
      const l = new THREE.LineLoop(circle(p.error, p.height), new THREE.LineBasicMaterial({ color: theme.ink, transparent: true, opacity: 0.85 }));
      scene.add(l);
      return l;
    });
    const spokes: number[] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let i = 0; i < points.length - 1; i++) {
        const p = points[i], n = points[i + 1];
        spokes.push(c * p.error, p.height, s * p.error, c * n.error, n.height, s * n.error);
      }
      spokes.push(0, 0, 0, c * points[0].error, points[0].height, s * points[0].error);
    }
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spokes, 3)), new THREE.LineBasicMaterial({ color: theme.ink, transparent: true, opacity: 0.28 })));
    highlight = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 96), new THREE.MeshBasicMaterial({ color: theme.signal, toneMapped: false }));
    highlight.rotation.x = Math.PI / 2;
    scene.add(highlight);
    packages = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.13, 0.18), new THREE.MeshStandardMaterial({ color: theme.ink, roughness: 0.6 }), N);
    packages.count = 0;
    packages.frustumCulled = false;
    scene.add(packages);
    // axes and labels (JetBrains Mono 13px via .c3-label)
    for (const p of points) { const l = label(`${p.height}`); l.position.set(-0.35, p.height, 0); scene.add(l); }
    const yTitle = label('Release height (m)', 'c3-label is-axis');
    yTitle.position.set(0, maxH + 1.3, 0);
    scene.add(yTitle);
    const xAxis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(6.6, 0.02, 0)]), inkMat);
    scene.add(xAxis);
    for (let r = 0; r <= 6; r++) { const l = label(`${r}`); l.position.set(r, 0.02, 0.45); scene.add(l); }
    const xTitle = label('Distance from target (m)', 'c3-label is-axis');
    xTitle.position.set(3.4, 0.02, 1.25);
    scene.add(xTitle);
    setHeight(current, false);
  }

  function setHeight(i: number, animate = true) {
    current = i;
    const p = points[i];
    rings.forEach((r, k) => { r.visible = k !== i; });
    highlight.scale.set(p.error, p.error, 1);
    highlight.position.y = p.height;
    const sigma = p.error / 1.2533;
    const items = Array.from({ length: N }, (_, k) => {
      const u = Math.random(), a = Math.random() * Math.PI * 2;
      const r = sigma * Math.sqrt(-2 * Math.log(1 - u));
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, T: Math.sqrt((2 * p.height) / G), delay: k * 0.025, jx: (Math.random() - 0.5) * 0.3, jz: (Math.random() - 0.5) * 0.3 };
    });
    drop = { t: animate && !reducedMotion() ? 0 : 1e6, items, h: p.height };
    packages.count = N;
    placePackages();
    requestRender(view);
  }

  function placePackages(): boolean {
    if (!drop) return false;
    let falling = false;
    drop.items.forEach((it, k) => {
      const t = Math.max(0, drop!.t - it.delay);
      const f = Math.min(1, t / it.T);
      const y = f >= 1 ? 0.07 : Math.max(0.07, drop!.h - 0.5 * G * t * t);
      // slight drift on the way down, settling on the landing point
      const wob = Math.sin(f * Math.PI) * 0.4;
      dummy.position.set(it.x * f + it.jx * wob, y, it.z * f + it.jz * wob);
      dummy.rotation.set(0, k, f < 1 ? t * 3 : 0);
      dummy.updateMatrix();
      packages.setMatrixAt(k, dummy.matrix);
      if (f < 1) falling = true;
    });
    packages.instanceMatrix.needsUpdate = true;
    return falling;
  }

  function goPreset(p: Preset, instant = false) {
    const t = new THREE.Vector3(1.2, maxH * 0.38, 0);
    const d = 30;
    controls.goTo(presetPosition(p, t, d), t, instant);
  }

  view = {
    host, frame, camera, controls,
    label: 'Interactive 3D chart: a cone of rings, one per release height from 1 m to 15 m, each as wide as the measured mean drop error. The table toggle shows the same numbers.',
    update(dt) {
      let moving = controls.update(dt, true);
      if (drop && drop.t < 1e5) {
        drop.t += dt;
        moving = placePackages() || moving;
      }
      return moving;
    },
    render(r) {
      r.render(scene, camera);
      css.setSize(frame.clientWidth, frame.clientHeight);
      css.render(scene, camera);
    },
    resize(w, h) { css.setSize(w, h); },
    dispose() { disposeTree(scene); labels.replaceChildren(); },
    restore() { build(); },
    fallback() { host.hidden = true; labels.hidden = true; poster.hidden = false; },
  };
  build();
  goPreset('three', true);
  register(view);
  document.addEventListener('sr:theme', () => { labels.replaceChildren(); build(); requestRender(view); });
  host.hidden = false;
  poster.hidden = true;
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => {
    b.hidden = false;
    b.addEventListener('click', () => { controls.markInteracted(); goPreset(b.dataset.view as Preset); });
  });
  return { setHeight: (i) => setHeight(i, true) };
}

// =====================================================================================
// 231 hours, session by session
// =====================================================================================
export function mountSkyline(root: HTMLElement, sessions: Session[], phases: { from: string; to: string; label: string }[], total: number): void {
  const { frame, host, poster, labels, hint } = common(root);
  const camera = new THREE.PerspectiveCamera(35, frame.clientWidth / Math.max(1, frame.clientHeight), 0.05, 100);
  const css = new CSS2DRenderer({ element: labels });
  const chip = document.createElement('div');
  chip.className = 'c3-chip';
  chip.hidden = true;
  frame.append(chip);
  let theme: Theme = readTheme();
  let scene: THREE.Scene;
  let bars: THREE.InstancedMesh;
  let barInfo: { s: Session; who: 'Aarav' | 'Abhinav'; hours: number }[] = [];
  let hovered = -1;
  const t0 = Date.UTC(2024, 7, 1), t1 = Date.UTC(2025, 8, 1);
  const L = 8;
  const X = (d: string) => -L / 2 + ((Date.parse(d) - t0) / (t1 - t0)) * L;
  const HPH = 0.32; // metres per hour
  const ROW = { Aarav: -0.32, Abhinav: 0.32 } as const;
  let view: View;
  const controls = new Controls(camera, {
    view: () => view, root, hint,
    onPreset: (n) => goPreset((['three', 'front', 'top'] as const)[n - 1] ?? 'three'),
    onReset: () => goPreset('three'),
  });
  // skip anything that doesn't parse (and say so)
  const valid = sessions.filter((s) => {
    const ok = !Number.isNaN(Date.parse(s.date)) && Number.isFinite(s.aarav) && Number.isFinite(s.abhinav);
    if (!ok) console.warn('[skyline] skipped a session row that did not parse', s);
    return ok;
  });

  function build() {
    theme = readTheme();
    scene = new THREE.Scene();
    scene.background = theme.ground;
    lights(scene);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(L + 2, 3.2), new THREE.MeshStandardMaterial({ color: theme.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    // 7 phase bands on the ground, alternating tone
    const toneA = theme.grid.clone(), toneB = theme.grid.clone().lerp(theme.ground, 0.55);
    phases.forEach((p, i) => {
      const x0 = X(p.from), x1 = X(p.to) + (L * 86400000) / (t1 - t0);
      const band = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 1.3), new THREE.MeshBasicMaterial({ color: i % 2 ? toneB : toneA, toneMapped: false }));
      band.rotation.x = -Math.PI / 2;
      band.position.set((x0 + x1) / 2, 0.002, 0);
      scene.add(band);
    });
    // month ticks along the front edge
    const tickPts: number[] = [];
    const months = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
    months.forEach((m, i) => {
      const d = new Date(Date.UTC(2024, 7 + i, 1)).toISOString().slice(0, 10);
      const x = X(d);
      tickPts.push(x, 0.004, 0.66, x, 0.004, 0.8);
      const l = label(i === 0 || m === 'Jan' ? `${m} ${i === 0 ? 2024 : 2025}` : m);
      l.position.set(x + 0.02, 0.004, 1.0);
      scene.add(l);
    });
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3)), new THREE.LineBasicMaterial({ color: theme.ink2 })));
    for (const who of ['Aarav', 'Abhinav'] as const) { const l = label(who, 'c3-label is-axis'); l.position.set(-L / 2 - 0.45, 0.004, ROW[who]); scene.add(l); }
    // bars: one per person per session, slim, --ink at 0.85
    barInfo = [];
    for (const s of valid) for (const who of ['Aarav', 'Abhinav'] as const) {
      const h = who === 'Aarav' ? s.aarav : s.abhinav;
      if (h > 0) barInfo.push({ s, who, hours: h });
    }
    bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 1, 0.34), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, transparent: true, opacity: 0.85 }), barInfo.length);
    const m = new THREE.Object3D();
    barInfo.forEach((b, i) => {
      m.position.set(X(b.s.date), (b.hours * HPH) / 2, ROW[b.who]);
      m.scale.set(1, b.hours * HPH, 1);
      m.updateMatrix();
      bars.setMatrixAt(i, m.matrix);
      bars.setColorAt(i, i === hovered ? theme.signal : theme.ink);
    });
    scene.add(bars);
    // running total behind the bars, rising to the total
    let cum = 0;
    const pts = [new THREE.Vector3(X(valid[0].date), 0.01, -0.85)];
    for (const s of valid) { cum += s.aarav + s.abhinav; pts.push(new THREE.Vector3(X(s.date), (cum / total) * 2.2, -0.85)); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: theme.ink2 })));
    const end = pts[pts.length - 1];
    const tl = label(`${total} h`, 'c3-label is-axis');
    tl.position.set(end.x + 0.25, end.y + 0.12, end.z);
    scene.add(tl);
  }

  // Fit the whole 8 m timeline plus its labels (about 11 m wide) to the frame's width.
  function fitDistance(p: Preset): number {
    const aspect = Math.max(0.5, frame.clientWidth / Math.max(1, frame.clientHeight));
    const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect;
    const need = 5.9 / halfW;
    return p === 'top' ? Math.max(7, need * 0.95) : p === 'front' ? Math.max(8, need * 1.05) : Math.max(9, need * 1.12);
  }
  function goPreset(p: Preset, instant = false) {
    const t = new THREE.Vector3(-0.3, 0.7, 0);
    const d = fitDistance(p);
    controls.setDistanceLimits(fitDistance('three'));
    if (p === 'three') {
      // front-left, but shallow (28°) so the near end of the 8 m timeline stays in frame
      const az = THREE.MathUtils.degToRad(-28), el = THREE.MathUtils.degToRad(30);
      const pos = t.clone().add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d));
      controls.goTo(pos, t, instant);
      return;
    }
    controls.goTo(presetPosition(p, t, d, true), t, instant);
  }

  function setHover(i: number, x = 0, y = 0) {
    if (i !== hovered && bars) {
      if (hovered >= 0) bars.setColorAt(hovered, theme.ink);
      if (i >= 0) bars.setColorAt(i, theme.signal);
      if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
      hovered = i;
      requestRender(view);
    }
    if (i < 0) { chip.hidden = true; return; }
    const b = barInfo[i];
    const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(b.s.date));
    chip.replaceChildren();
    const strong = document.createElement('strong');
    strong.textContent = date;
    chip.append(strong, document.createElement('br'), b.s.task, document.createElement('br'), `${b.who}: ${b.hours} h`);
    chip.hidden = false;
    const fw = frame.clientWidth;
    chip.style.transform = `translate(${Math.min(x + 12, fw - 250)}px, ${Math.max(0, y - 70)}px)`;
  }
  const ray = new THREE.Raycaster();
  function pick(e: PointerEvent) {
    const r = frame.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = bars ? ray.intersectObject(bars, false)[0] : undefined;
    setHover(hit?.instanceId ?? -1, e.clientX - r.left, e.clientY - r.top);
  }
  host.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && e.buttons === 0) pick(e); });
  host.addEventListener('pointerleave', () => setHover(-1));
  let down: { x: number; y: number } | null = null;
  host.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  host.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse' && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) pick(e);
    down = null;
  });

  view = {
    host, frame, camera, controls,
    label: `Interactive 3D chart of ${valid.length} logged work sessions from August 2024 to August 2025, one bar per person per session, rising to ${total} hours in total. The table toggle lists every session.`,
    update(dt) { return controls.update(dt, true); },
    render(r) {
      r.render(scene, camera);
      css.setSize(frame.clientWidth, frame.clientHeight);
      css.render(scene, camera);
    },
    resize(w, h) { css.setSize(w, h); },
    dispose() { disposeTree(scene); labels.replaceChildren(); },
    restore() { build(); },
    fallback() { host.hidden = true; labels.hidden = true; chip.hidden = true; poster.hidden = false; },
  };
  build();
  goPreset('three', true);
  register(view);
  document.addEventListener('sr:theme', () => { labels.replaceChildren(); build(); requestRender(view); });
  host.hidden = false;
  poster.hidden = true;
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => {
    b.hidden = false;
    b.addEventListener('click', () => { controls.markInteracted(); goPreset(b.dataset.view as Preset); });
  });
}
