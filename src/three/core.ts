// Shared 3D runtime: one WebGLRenderer for every 3D canvas on the page. The renderer's canvas is
// moved into whichever view is most in view; other visible views keep a snapshot of their last
// frame. Rendering happens on demand only, pauses off-screen and when the tab is hidden, and a
// view's GPU resources are disposed after 10 s out of view.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { reducedMotion, isApple } from '../scripts/util';

export const IS_MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 768;
const DPR_CAP = IS_MOBILE ? 1.5 : 1.75;
export const SHADOW_SIZE = IS_MOBILE ? 1024 : 2048;

// ---------------------------------------------------------------- theme
export interface Theme { dark: boolean; bg: THREE.Color; bg2: THREE.Color; line: THREE.Color; ink: THREE.Color; ink2: THREE.Color; signal: THREE.Color; ground: THREE.Color; grid: THREE.Color }
export function readTheme(): Theme {
  const cs = getComputedStyle(document.documentElement);
  const c = (v: string, fb: string) => new THREE.Color((cs.getPropertyValue(v).trim() || fb));
  const dark = document.documentElement.dataset.theme !== 'light';
  return {
    dark,
    bg: c('--bg', '#0A0F0D'), bg2: c('--bg-2', '#111915'), line: c('--line', '#24322C'),
    ink: c('--ink', '#EAF2EE'), ink2: c('--ink-2', '#A9BBB3'), signal: c('--signal', '#FF5B1F'),
    ground: new THREE.Color(dark ? '#111915' : '#E9EEEB'),
    grid: new THREE.Color(dark ? '#24322C' : '#CBD5D0'),
  };
}

// ---------------------------------------------------------------- views
export interface View {
  /** The element the canvas lives in ([data-gl]). */
  host: HTMLElement;
  /** The element whose size the canvas takes ([data-frame]). */
  frame: HTMLElement;
  label: string;
  camera: THREE.PerspectiveCamera;
  controls: Controls;
  /** Advance animations by dt seconds. Return true while anything still moves. */
  update(dt: number): boolean;
  render(r: THREE.WebGLRenderer): void;
  resize?(w: number, h: number): void;
  /** Free GPU resources (called after 10 s out of view). */
  dispose(): void;
  /** Rebuild after dispose(). */
  restore(): Promise<void> | void;
  /** No WebGL any more: show the static state. */
  fallback(): void;
  onKey?(e: KeyboardEvent): boolean;
  disposed?: boolean;
}

interface Slot { view: View; ratio: number; outSince: number; snapshot: HTMLCanvasElement | null; dirty: boolean }

let renderer: THREE.WebGLRenderer | null = null;
const slots: Slot[] = [];
let active: Slot | null = null;
let io: IntersectionObserver | null = null;
let ro: ResizeObserver | null = null;
let raf = 0;
let last = 0;
let lostCount = 0;
let dead = false;

// performance: below 40 fps, turn off shadows first, then lower the pixel ratio
const perf = { frames: [] as number[], step: 0, dpr: Math.min(DPR_CAP, devicePixelRatio || 1) };
export const fpsLog: { avg: number; at: number; step: number }[] = [];
(window as unknown as { __srFps: typeof fpsLog }).__srFps = fpsLog;

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export function getRenderer(): THREE.WebGLRenderer {
  if (renderer) return renderer;
  const r = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, alpha: false, powerPreference: 'high-performance' });
  r.setPixelRatio(perf.dpr);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const canvas = r.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // allow one restore
    lostCount++;
    if (lostCount > 1) { dead = true; slots.forEach((s) => s.view.fallback()); }
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (dead) return;
    slots.forEach((s) => { s.view.disposed = true; });
    if (active) void reactivate(active);
  });
  renderer = r;
  return r;
}

export const isDead = () => dead;

/** PMREM-filtered RoomEnvironment (no downloaded HDRI). */
export function roomEnvironment(r: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(r);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return env;
}

function sizeOf(v: View): [number, number] {
  return [Math.max(1, v.frame.clientWidth), Math.max(1, v.frame.clientHeight)];
}

function snapshotInto(slot: Slot): void {
  if (!renderer) return;
  const src = renderer.domElement;
  let snap = slot.snapshot;
  if (!snap) {
    snap = document.createElement('canvas');
    snap.className = 'gl-snapshot';
    snap.setAttribute('aria-hidden', 'true');
    slot.snapshot = snap;
  }
  snap.width = src.width; snap.height = src.height;
  // render once more so the drawing buffer is valid, then copy it
  slot.view.render(renderer);
  snap.getContext('2d')?.drawImage(src, 0, 0);
  slot.view.host.append(snap);
}

async function reactivate(slot: Slot): Promise<void> {
  if (slot.view.disposed) { await slot.view.restore(); slot.view.disposed = false; }
  slot.dirty = true;
  kick();
}

function activate(slot: Slot | null): void {
  if (slot === active || dead) return;
  const r = getRenderer();
  if (active) {
    snapshotInto(active);
    active.view.controls.detach();
  }
  active = slot;
  if (!slot) return;
  slot.snapshot?.remove();
  slot.view.host.append(r.domElement);
  r.domElement.setAttribute('aria-label', slot.view.label);
  const [w, h] = sizeOf(slot.view);
  r.setSize(w, h, false);
  slot.view.camera.aspect = w / h;
  slot.view.camera.updateProjectionMatrix();
  slot.view.resize?.(w, h);
  slot.view.controls.attach(r.domElement);
  void reactivate(slot);
}

function pickActive(): void {
  let best: Slot | null = null;
  for (const s of slots) if (s.ratio > 0 && (!best || s.ratio > best.ratio)) best = s;
  // keep the current one when it's still visible and the difference is small (no flicker)
  if (active && active.ratio > 0 && best && best !== active && best.ratio - active.ratio < 0.15) return;
  activate(best ?? (active && active.ratio > 0 ? active : null));
  if (!best) kick();
}

export function register(view: View): void {
  getRenderer();
  const slot: Slot = { view, ratio: 0, outSince: performance.now(), snapshot: null, dirty: true };
  slots.push(slot);
  io ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      const s = slots.find((x) => x.view.frame === e.target);
      if (!s) continue;
      s.ratio = e.isIntersecting ? e.intersectionRatio || 0.001 : 0;
      if (s.ratio === 0) s.outSince = performance.now();
      else if (s.view.disposed && s === active) void reactivate(s);
    }
    pickActive();
  }, { threshold: [0, 0.01, 0.1, 0.25, 0.5, 0.75, 1] });
  io.observe(view.frame);
  ro ??= new ResizeObserver((entries) => {
    for (const e of entries) {
      const s = slots.find((x) => x.view.frame === e.target);
      if (!s) continue;
      const [w, h] = sizeOf(s.view);
      s.view.camera.aspect = w / h;
      s.view.camera.updateProjectionMatrix();
      s.view.resize?.(w, h);
      if (s === active && renderer) { renderer.setSize(w, h, false); s.dirty = true; kick(); }
    }
  });
  ro.observe(view.frame);
}

export function requestRender(view: View): void {
  const s = slots.find((x) => x.view === view);
  if (s) { s.dirty = true; kick(); }
}

function kick(): void {
  if (!raf && !document.hidden && !dead) { last = performance.now(); raf = requestAnimationFrame(loop); }
}

function adapt(dt: number): void {
  perf.frames.push(dt);
  if (perf.frames.length < 90) return;
  const avg = perf.frames.length / perf.frames.reduce((a, b) => a + b, 0);
  perf.frames.length = 0;
  fpsLog.push({ avg: Math.round(avg), at: Math.round(performance.now()), step: perf.step });
  if (fpsLog.length > 50) fpsLog.shift();
  if (avg >= 40 || !renderer) return;
  if (perf.step === 0) {
    renderer.shadowMap.enabled = false;
    perf.step = 1;
  } else if (perf.dpr > 1) {
    perf.dpr = Math.max(1, perf.dpr - 0.25);
    renderer.setPixelRatio(perf.dpr);
    if (active) { const [w, h] = sizeOf(active.view); renderer.setSize(w, h, false); }
    perf.step = 2;
  }
}

function loop(now: number): void {
  raf = 0;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const now2 = performance.now();
  // dispose views that have been out of view for 10 s
  for (const s of slots) {
    if (s !== active && s.ratio === 0 && !s.view.disposed && now2 - s.outSince > 10000) {
      s.view.dispose();
      s.view.disposed = true;
      s.snapshot?.remove();
      s.snapshot = null;
    }
  }
  if (!active || active.ratio === 0 || !renderer || active.view.disposed) {
    if (slots.some((s) => s.ratio === 0 && !s.view.disposed)) window.setTimeout(kick, 10500);
    return;
  }
  const moving = active.view.update(dt);
  if (moving || active.dirty) {
    active.view.render(renderer);
    active.dirty = false;
  }
  if (moving) { adapt(dt); raf = requestAnimationFrame(loop); }
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

// ---------------------------------------------------------------- controls
export interface ControlsOptions {
  view: () => View;
  root: HTMLElement; // exhibit root (for the hint and the "leave" focus target)
  hint: HTMLElement | null;
  onPreset?: (n: number) => void;
  onExplodeToggle?: () => void;
  onReset?: () => void;
  onInteract?: () => void;
}

const hintsShown = new Set<string>();
export function showHint(el: HTMLElement | null, key: string, text: string): void {
  if (!el || hintsShown.has(key)) return;
  hintsShown.add(key);
  el.textContent = text;
  el.hidden = false;
  window.setTimeout(() => { el.hidden = true; }, 2000);
}

/**
 * OrbitControls with the site's rules: damping 0.08, rotate speed 0.6, zoom 0.5x-3x of the default
 * distance, no pan, never below the ground. The page always scrolls: wheel zoom only with Ctrl/⌘,
 * one finger scrolls, two fingers rotate and pinch. Idle auto-rotate (4°/s) after 6 s, only until
 * the visitor first interacts, never with reduced motion.
 */
export class Controls {
  orbit: OrbitControls;
  camera: THREE.PerspectiveCamera;
  defaultDistance = 1;
  private opts: ControlsOptions;
  private canvas: HTMLCanvasElement | null = null;
  private tween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number; dur: number } | null = null;
  private interacted = false;
  private idleSince = performance.now();
  private listeners: [EventTarget, string, EventListener, AddEventListenerOptions | boolean][] = [];

  constructor(camera: THREE.PerspectiveCamera, opts: ControlsOptions) {
    this.camera = camera;
    this.opts = opts;
    const o = new OrbitControls(camera);
    o.enableDamping = true;
    o.dampingFactor = 0.08;
    o.rotateSpeed = 0.6;
    o.enablePan = false;
    o.enableZoom = true;
    o.maxPolarAngle = Math.PI / 2 - 0.04;
    o.minPolarAngle = 0.0001;
    o.touches = { ONE: -1 as unknown as THREE.TOUCH, TWO: THREE.TOUCH.DOLLY_ROTATE };
    o.autoRotateSpeed = (4 / 12) * 2; // OrbitControls: speed 2 = 12°/s
    o.addEventListener('start', () => this.markInteracted());
    o.addEventListener('change', () => requestRender(this.opts.view()));
    this.orbit = o;
  }

  setDistanceLimits(d: number): void {
    this.defaultDistance = d;
    this.orbit.minDistance = d * 0.5;
    this.orbit.maxDistance = d * 3;
  }

  markInteracted(): void {
    this.interacted = true;
    this.orbit.autoRotate = false;
    this.idleSince = performance.now();
    this.opts.onInteract?.();
  }

  private on(t: EventTarget, type: string, fn: EventListener, o: AddEventListenerOptions | boolean = false): void {
    t.addEventListener(type, fn, o);
    this.listeners.push([t, type, fn, o]);
  }

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.orbit.connect(canvas);
    canvas.style.touchAction = 'pan-x pan-y'; // OrbitControls sets 'none'; one finger must scroll the page
    const host = this.opts.view().host;
    // Wheel: without Ctrl/⌘ the event never reaches OrbitControls, so the page scrolls normally.
    this.on(host, 'wheel', ((e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) { this.markInteracted(); return; }
      e.stopPropagation();
      showHint(this.opts.hint, 'wheel', `Hold ${isApple() ? '⌘' : 'Ctrl'} and scroll to zoom`);
    }) as EventListener, { capture: true, passive: true });
    this.on(canvas, 'pointerdown', ((e: PointerEvent) => {
      if (e.pointerType === 'touch' && e.isPrimary) showHint(this.opts.hint, 'touch', 'Use two fingers to rotate');
      if (e.pointerType !== 'touch') this.markInteracted();
    }) as EventListener);
    this.on(canvas, 'touchstart', ((e: TouchEvent) => { if (e.touches.length > 1) this.markInteracted(); }) as EventListener, { passive: true });
    this.on(canvas, 'keydown', ((e: KeyboardEvent) => this.onKey(e)) as EventListener);
  }

  detach(): void {
    this.orbit.disconnect();
    for (const [t, type, fn, o] of this.listeners) t.removeEventListener(type, fn, o);
    this.listeners = [];
    this.canvas = null;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const v = this.opts.view();
    let handled = true;
    const step = THREE.MathUtils.degToRad(10);
    switch (e.key) {
      case 'ArrowLeft': this.rotateBy(-step, 0); break;
      case 'ArrowRight': this.rotateBy(step, 0); break;
      case 'ArrowUp': this.rotateBy(0, -step); break;
      case 'ArrowDown': this.rotateBy(0, step); break;
      case '+': case '=': this.zoom(0.85); break;
      case '-': case '_': case '−': this.zoom(1 / 0.85); break;
      case '1': case '2': case '3': case '4': this.opts.onPreset?.(Number(e.key)); break;
      case 'e': case 'E': this.opts.onExplodeToggle?.(); break;
      case 'r': case 'R': this.opts.onReset?.(); break;
      case 'Escape': {
        const next = this.opts.root.querySelector<HTMLElement>('[data-controls] button, [data-controls] input');
        (next ?? this.canvas)?.blur();
        next?.focus();
        break;
      }
      default: handled = Boolean(v.onKey?.(e));
    }
    if (handled) { e.preventDefault(); this.markInteracted(); requestRender(v); }
  }

  rotateBy(dAz: number, dPol: number): void {
    const t = this.orbit.target;
    const off = this.camera.position.clone().sub(t);
    const s = new THREE.Spherical().setFromVector3(off);
    s.theta += dAz;
    s.phi = THREE.MathUtils.clamp(s.phi + dPol, this.orbit.minPolarAngle, this.orbit.maxPolarAngle);
    off.setFromSpherical(s);
    this.camera.position.copy(t).add(off);
    this.orbit.update();
  }

  zoom(f: number): void {
    const t = this.orbit.target;
    const off = this.camera.position.clone().sub(t);
    const d = THREE.MathUtils.clamp(off.length() * f, this.orbit.minDistance, this.orbit.maxDistance);
    off.setLength(d);
    this.camera.position.copy(t).add(off);
    this.orbit.update();
    this.markInteracted();
    requestRender(this.opts.view());
  }

  /** Move the camera to `pos` looking at `target`: 600 ms, or instantly with reduced motion. */
  goTo(pos: THREE.Vector3, target: THREE.Vector3, instant = false): void {
    if (instant || reducedMotion()) {
      this.tween = null;
      this.camera.position.copy(pos);
      this.orbit.target.copy(target);
      this.orbit.update();
    } else {
      this.tween = { from: this.camera.position.clone(), to: pos.clone(), tFrom: this.orbit.target.clone(), tTo: target.clone(), t: 0, dur: 0.6 };
    }
    requestRender(this.opts.view());
  }

  /** Per frame. Returns true while the camera moves. */
  update(dt: number, inView: boolean): boolean {
    let moving = false;
    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = 1 - Math.pow(1 - tw.t, 3);
      // move along a sphere-ish path: interpolate direction and distance separately
      const a = tw.from.clone().sub(tw.tFrom), b = tw.to.clone().sub(tw.tTo);
      const la = a.length(), lb = b.length();
      const dir = a.normalize().lerp(b.normalize(), k).normalize();
      const tgt = tw.tFrom.clone().lerp(tw.tTo, k);
      this.camera.position.copy(tgt).addScaledVector(dir, la + (lb - la) * k);
      this.orbit.target.copy(tgt);
      if (tw.t >= 1) this.tween = null;
      moving = true;
    }
    const idle = !this.interacted && inView && !reducedMotion() && performance.now() - this.idleSince > 6000;
    this.orbit.autoRotate = idle;
    const changed = this.orbit.update(dt);
    return moving || changed || idle;
  }
}

/** Camera positions for the view presets around `target` at distance `d`. */
export function presetPosition(name: 'top' | 'front' | 'side' | 'three', target: THREE.Vector3, d: number, frontLeft = false): THREE.Vector3 {
  const t = target.clone();
  switch (name) {
    case 'top': return t.add(new THREE.Vector3(0, d, 0.0001 * d));
    case 'front': return t.add(new THREE.Vector3(0, d * 0.12, d));
    case 'side': return t.add(new THREE.Vector3(d, d * 0.12, 0));
    default: {
      const az = frontLeft ? -Math.PI / 4 : Math.PI / 4;
      return t.add(new THREE.Vector3(Math.sin(az) * d * 0.78, d * 0.52, Math.cos(az) * d * 0.78));
    }
  }
}

/** Fetch with true byte progress (no spinners: a thin line shows the bytes loaded). */
export async function fetchWithProgress(url: string, onProgress: (loaded: number, total: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, total);
  }
  const out = new Uint8Array(loaded);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  return out.buffer;
}

/** Dispose every geometry, material and texture under `root`. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose?.();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
      mat.dispose();
    }
  });
}
