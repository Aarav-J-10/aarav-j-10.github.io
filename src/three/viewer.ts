// "Hold the drone": the interactive 3D viewer. Loads the prebuilt GLBs (the geometry is never
// rebuilt here), then wires the control rail, hotspots, part panel and screen-reader list.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  register, requestRender, getRenderer, readTheme, Controls, presetPosition, fetchWithProgress, disposeTree,
  roomEnvironment, IS_MOBILE, SHADOW_SIZE, showHint, type View, type Theme,
} from './core';
import { reducedMotion } from '../scripts/util';
import { openLightbox } from '../exhibits/lightbox';
import partsJson from '../data/parts.json';
import hsDelivery from '../data/hotspots-delivery.json';
import hsScout from '../data/hotspots-scout.json';

declare const __THREE_VERSION__: string;
const DRACO_PATH = `https://cdn.jsdelivr.net/npm/three@${__THREE_VERSION__}/examples/jsm/libs/draco/gltf/`;
const BLUEPRINT = new THREE.Color('#0D3A78');

type ModelKey = 'delivery' | 'scout';
type Show = ModelKey | 'both';
type Mode = 'solid' | 'wire' | 'xray' | 'blueprint';
type Preset = 'top' | 'front' | 'side' | 'three';
interface PartInfo { name: string; job: string; spec: string; nodes: string[]; photo: string }
interface Hotspot { part: string; node: string; offset: number[]; scan: number[] }
interface Exploder { node: THREE.Object3D; home: THREE.Vector3; v: THREE.Vector3; centre: THREE.Vector3 }
interface Prop { node: THREE.Object3D; dir: number; disc: THREE.Mesh; blades: THREE.Mesh[] }
interface Loaded {
  key: ModelKey;
  scan: boolean;
  holder: THREE.Group;
  meshes: THREE.Mesh[];
  parts: Map<string, THREE.Object3D[]>;
  exploders: Exploder[];
  props: Prop[];
  lift: number;
  centre: THREE.Vector3;
  edges: THREE.LineSegments[] | null;
  shadow: THREE.Mesh;
}

const PARTS = partsJson as unknown as Record<ModelKey, Record<string, PartInfo>>;
const HOTSPOTS: Record<ModelKey, Hotspot[]> = { delivery: hsDelivery.hotspots, scout: hsScout.hotspots };
const DISTANCE: Record<Show, number> = { delivery: 1.25, scout: 0.46, both: 1.75 };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------------------------------------------------------------- small textures (made here, not in the GLB)
function textTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${text.length > 4 ? 84 : 96}px "Archivo Variable", Arial, sans-serif`;
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Procedural 2/2 twill normal map for the carbon plate. */
function twillNormalMap(): THREE.DataTexture {
  const N = 64, tow = 8;
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = Math.floor(x / tow), cy = Math.floor(y / tow);
    const warpOver = ((cx + cy) % 4) < 2;
    const u = (x % tow) / tow, v = (y % tow) / tow;
    const bump = warpOver ? Math.sin(Math.PI * u) : Math.sin(Math.PI * v);
    h[y * N + x] = bump * (warpOver ? 1 : 0.8);
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)];
    const dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    const n = new THREE.Vector3(-dx * 1.4, -dy * 1.4, 1).normalize();
    const i = (y * N + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 7, 1 / 7); // one tile per ~7 mm (plate UVs are in mm)
  t.needsUpdate = true;
  return t;
}
function radialTexture(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
/** Screen-space inverted hull: a constant 2 px outline without post-processing (mobile). */
function hullMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uPx: { value: 2 }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `uniform float uPx; uniform vec2 uRes;
      void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        vec4 n = projectionMatrix * modelViewMatrix * vec4(position + normal * 0.5, 1.0);
        vec2 d = n.xy / n.w - p.xy / p.w; float l = length(d); if (l > 0.0) d /= l;
        p.xy += d * uPx * 2.0 / uRes * p.w; gl_Position = p; }`,
    fragmentShader: 'uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }',
    side: THREE.BackSide,
  });
}

// ---------------------------------------------------------------- mount
export async function mountViewer(root: HTMLElement, onProgress: (f: number) => void): Promise<void> {
  const q = <T extends Element>(s: string) => root.querySelector<T>(s);
  const frame = q<HTMLElement>('[data-frame]')!;
  const host = q<HTMLElement>('[data-gl]')!;
  const poster = q<HTMLElement>('[data-poster]')!;
  const hotLayer = q<HTMLElement>('[data-hotspots]')!;
  const hint = q<HTMLElement>('[data-hint]');
  const announceEl = q<HTMLElement>('[data-announce]');
  const panel = { detail: q<HTMLElement>('[data-panel-detail]')!, name: q<HTMLElement>('[data-panel-name]')!, job: q<HTMLElement>('[data-panel-job]')!, spec: q<HTMLElement>('[data-panel-spec]')!, photo: q<HTMLButtonElement>('[data-panel-photo]')! };
  const srList = q<HTMLElement>('[data-sr-parts]')!;
  const photos = JSON.parse(root.dataset.photos || '{}') as Record<string, { src: string; alt: string }>;
  const urls = JSON.parse(root.dataset.models || '{}') as Record<string, string>;

  // ---- load both GLBs with byte-by-byte progress
  const buffers: Record<string, ArrayBuffer> = {};
  const progress: Record<string, [number, number]> = { delivery: [0, 1], scout: [0, 1] };
  const report = () => {
    const l = progress.delivery[0] + progress.scout[0];
    const t = Math.max(l, (progress.delivery[1] || 0) + (progress.scout[1] || 0));
    onProgress(t ? l / t : 0);
  };
  await Promise.all((['delivery', 'scout'] as const).map(async (k) => {
    buffers[k] = await fetchWithProgress(urls[k], (l, t) => { progress[k] = [l, t || l * 1.2]; report(); });
  }));
  onProgress(1);

  const draco = new DRACOLoader().setDecoderPath(DRACO_PATH);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const parse = (buf: ArrayBuffer) => new Promise<THREE.Group>((res, rej) => loader.parse(buf.slice(0), '', (g) => res(g.scene), rej));

  // ---- state that survives dispose/restore
  let theme: Theme = readTheme();
  let show: Show = 'delivery';
  let mode: Mode = 'solid';
  let source: 'spec' | 'scan' = 'spec';
  let explodeTarget = 0, explodeCur = 0;
  let spinning = false;
  let selected: string | null = null;
  let release: { t: number; landedAt: number | null } | null = null;
  let anchorsDirty = true;
  let lastOcclusion = 0;

  // ---- scene objects (rebuilt on restore)
  let scene: THREE.Scene;
  let env: THREE.Texture;
  let ground: THREE.Mesh, grid50: THREE.GridHelper, grid10: THREE.GridHelper, keyLight: THREE.DirectionalLight;
  let models: Partial<Record<ModelKey, Loaded>> = {};
  let leaders: THREE.LineSegments;
  let sceneExtras: THREE.Group; // scale bar and A4 outline for "Side by side"
  let composer: (EffectComposer & { userKey?: string }) | null = null;
  let outline: OutlinePass | null = null;
  let hulls: THREE.Mesh[] = [];
  const hullMat = hullMaterial(theme.signal.clone());
  const blurTex = radialTexture('rgba(255,255,255,0.0)', 'rgba(255,255,255,1)');
  const shadowTex = radialTexture('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)');

  const camera = new THREE.PerspectiveCamera(32, frame.clientWidth / Math.max(1, frame.clientHeight), 0.01, 40);
  let view: View;
  const controls = new Controls(camera, {
    view: () => view,
    root,
    hint,
    onPreset: (n) => goPreset((['top', 'front', 'side', 'three'] as const)[n - 1]),
    onExplodeToggle: () => setExplode(explodeTarget > 0.5 ? 0 : 1, true),
    onReset: () => resetView(),
  });

  async function loadModel(key: ModelKey, scan: boolean): Promise<Loaded> {
    const g = scan ? await parse(await (await fetch(urls[`${key}Scan`])).arrayBuffer()) : await parse(buffers[key]);
    const holder = new THREE.Group();
    holder.name = `${key}-holder`;
    holder.add(g);
    const meshes: THREE.Mesh[] = [];
    const parts = new Map<string, THREE.Object3D[]>();
    const exploders: Exploder[] = [];
    const props: Prop[] = [];
    const twill = twillNormalMap();
    g.traverse((o) => {
      const ud = o.userData as { part?: string; explode?: number[]; spin?: number; decal?: string; kind?: string; propRadius?: number };
      if (ud.part && (o.parent?.userData as { part?: string })?.part !== ud.part) parts.set(ud.part, [...(parts.get(ud.part) ?? []), o]);
      if (Array.isArray(ud.explode) && ud.explode.some((n) => n !== 0)) exploders.push({ node: o, home: o.position.clone(), v: new THREE.Vector3(...ud.explode), centre: new THREE.Vector3() });
      if (!(o as THREE.Mesh).isMesh) return;
      const m = o as THREE.Mesh;
      let a: THREE.Object3D | null = m, partKey = '', kind = '';
      while (a) { const u = a.userData as { part?: string; kind?: string }; partKey ||= u.part ?? ''; kind ||= u.kind ?? ''; a = a.parent; }
      m.userData.partKey = partKey;
      m.userData.kind = kind;
      if (ud.decal) {
        m.material = new THREE.MeshBasicMaterial({ map: textTexture(ud.decal), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false });
        m.castShadow = false;
        m.userData.isDecal = true;
      } else {
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        if (ud.kind === 'carbon' || mat.name === 'carbon') { mat.normalMap = twill; mat.normalScale.set(0.55, 0.55); }
        m.material = mat;
        m.castShadow = true;
        m.receiveShadow = true;
      }
      m.userData.base = { opacity: (m.material as THREE.Material).opacity, transparent: (m.material as THREE.Material).transparent };
      meshes.push(m);
    });
    g.traverse((o) => {
      const ud = o.userData as { spin?: number; propRadius?: number };
      if (!ud.spin) return;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(ud.propRadius ?? 100, 48), new THREE.MeshBasicMaterial({ color: 0x0c0c0c, alphaMap: blurTex, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }));
      disc.rotation.x = -Math.PI / 2;
      disc.visible = false;
      disc.name = `${o.name}_blur`;
      o.add(disc);
      const blades: THREE.Mesh[] = [];
      o.traverse((c) => { if ((c as THREE.Mesh).isMesh && c !== disc) blades.push(c as THREE.Mesh); });
      props.push({ node: o, dir: ud.spin, disc, blades });
    });
    // sit on the ground; the delivery drone hovers with its box 300 mm up so the release has room
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const lift = key === 'delivery' && !scan ? 0.3 : 0.002;
    g.position.y = -box.min.y + lift;
    holder.updateMatrixWorld(true);
    for (const e of exploders) {
      const b = new THREE.Box3().setFromObject(e.node);
      b.getCenter(e.centre);
    }
    const centre = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: key === 'delivery' ? 0.35 : 0.6 }));
    shadow.rotation.x = -Math.PI / 2;
    const size = box.getSize(new THREE.Vector3());
    shadow.scale.set(size.x * 1.3, size.z * 1.3, 1);
    shadow.position.set(centre.x, 0.0015, centre.z);
    holder.add(shadow);
    return { key, scan, holder, meshes, parts, exploders, props, lift, centre, edges: null, shadow };
  }

  async function build(first: boolean): Promise<void> {
    const r = getRenderer();
    theme = readTheme();
    scene = new THREE.Scene();
    env = roomEnvironment(r);
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    keyLight = new THREE.DirectionalLight(0xffe6cc, 2.4);
    keyLight.position.set(0.9, 1.7, 1.1);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    const sc = keyLight.shadow.camera;
    sc.left = -1.1; sc.right = 1.1; sc.top = 1.1; sc.bottom = -1.1; sc.near = 0.1; sc.far = 5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.002;
    const rim = new THREE.DirectionalLight(0xc4d8ff, 1.3);
    rim.position.set(-1.3, 0.9, -1.5);
    const hemi = new THREE.HemisphereLight(0xe4ecff, 0x2b2822, 0.5);
    scene.add(keyLight, keyLight.target, rim, hemi);
    ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: theme.ground, roughness: 1, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    grid50 = makeGrid50();
    grid10 = new THREE.GridHelper(1.6, 160, 0xffffff, 0xffffff); // 10 mm cells for blueprint mode
    (grid10.material as THREE.Material).transparent = true;
    (grid10.material as THREE.Material).opacity = 0.12;
    grid10.position.y = 0.0006;
    grid10.visible = false;
    scene.add(grid50, grid10);
    leaders = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: theme.ink2, dashSize: 0.008, gapSize: 0.006, transparent: true, opacity: 0.9 }));
    leaders.frustumCulled = false;
    scene.add(leaders);
    sceneExtras = buildScaleExtras();
    scene.add(sceneExtras);
    models = {};
    for (const k of ['delivery', 'scout'] as const) {
      const m = await loadModel(k, source === 'scan' && k === show && Boolean(urls[`${k}Scan`]));
      models[k] = m;
      scene.add(m.holder);
    }
    composer = null; outline = null;
    applyShow(true, !first);
    if (spinning) setSpin(true);
  }

  // 1 m scale bar and an A4 outline on the ground, for true relative scale in "Side by side".
  const extraLabels: { el: HTMLElement; at: THREE.Vector3 }[] = [];
  function buildScaleExtras(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({ color: theme.ink });
    const pts: number[] = [-0.5, 0.002, 0.42, 0.5, 0.002, 0.42];
    for (let i = 0; i <= 10; i++) { const x = -0.5 + i * 0.1; const h = i % 5 === 0 ? 0.03 : 0.015; pts.push(x, 0.002, 0.42 - h, x, 0.002, 0.42 + h); }
    const bar = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), mat);
    const a4 = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[0.25, 0.17], [0.547, 0.17], [0.547, 0.38], [0.25, 0.38]].map(([x, z]) => new THREE.Vector3(x, 0.002, z))), mat);
    g.add(bar, a4);
    g.visible = false;
    if (!extraLabels.length) {
      for (const [text, at] of [['1 m', new THREE.Vector3(0, 0.002, 0.49)], ['A4 sheet', new THREE.Vector3(0.4, 0.002, 0.275)]] as const) {
        const el = document.createElement('span');
        el.className = 'scene-label';
        el.textContent = text;
        el.hidden = true;
        hotLayer.parentElement?.append(el);
        extraLabels.push({ el, at });
      }
    }
    return g;
  }

  // ---------------------------------------------------------------- display
  const current = (): Loaded[] => (show === 'both' ? [models.delivery!, models.scout!] : [models[show]!]).filter(Boolean);

  function ensureEdges(m: Loaded) {
    if (m.edges) return;
    m.edges = [];
    for (const mesh of m.meshes) {
      if (mesh.userData.isDecal) continue;
      const signal = mesh.userData.partKey === 'latch' || mesh.userData.partKey === 'payload';
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 28), new THREE.LineBasicMaterial({ color: signal ? theme.signal : theme.ink, transparent: true, opacity: 0.85 }));
      lines.userData.signal = signal;
      lines.raycast = () => {};
      mesh.add(lines);
      m.edges.push(lines);
    }
  }

  function applyMode() {
    const lineModes = mode === 'wire' || mode === 'blueprint';
    scene.background = mode === 'blueprint' ? BLUEPRINT : mode === 'wire' ? theme.bg : theme.ground;
    ground.visible = !lineModes;
    grid50.visible = mode !== 'blueprint';
    grid10.visible = mode === 'blueprint';
    keyLight.castShadow = !lineModes;
    (ground.material as THREE.MeshStandardMaterial).color.copy(theme.ground);
    for (const m of Object.values(models)) {
      if (!m) continue;
      m.shadow.visible = !lineModes;
      if (lineModes) ensureEdges(m);
      for (const l of m.edges ?? []) {
        l.visible = lineModes;
        (l.material as THREE.LineBasicMaterial).color.copy(mode === 'blueprint' ? new THREE.Color(0xffffff) : l.userData.signal ? theme.signal : theme.ink);
      }
      for (const mesh of m.meshes) {
        const mat = mesh.material as THREE.Material;
        mat.visible = !lineModes;
        const base = mesh.userData.base as { opacity: number; transparent: boolean };
        const xray = mode === 'xray' && mesh.userData.kind !== 'electronics' && !mesh.userData.isDecal;
        const dim = selected && mesh.userData.partKey !== selected && m.key === selectedModel();
        mat.transparent = base.transparent || xray || Boolean(dim);
        mat.opacity = (xray ? 0.25 : base.opacity) * (dim ? 0.4 : 1);
        mat.depthWrite = !xray && !mesh.userData.isDecal;
        mat.needsUpdate = true;
      }
      for (const l of m.edges ?? []) {
        const mesh = l.parent as THREE.Mesh;
        const dim = selected && mesh.userData.partKey !== selected;
        (l.material as THREE.LineBasicMaterial).opacity = dim ? 0.3 : 0.85;
      }
    }
    requestRender(view);
  }
  function makeGrid50(): THREE.GridHelper {
    const g = new THREE.GridHelper(4, 80, theme.grid, theme.grid); // 50 mm cells
    (g.material as THREE.Material).transparent = true;
    (g.material as THREE.Material).opacity = 0.55;
    g.position.y = 0.0006;
    return g;
  }

  function selectedModel(): ModelKey | null {
    if (!selected) return null;
    return selected in PARTS.delivery ? 'delivery' : 'scout';
  }

  function applyShow(instant = false, keepCamera = false) {
    for (const m of Object.values(models)) if (m) m.holder.visible = show === 'both' || m.key === show;
    if (models.delivery && models.scout) {
      models.delivery.holder.position.x = show === 'both' ? -0.36 : 0;
      models.scout.holder.position.x = show === 'both' ? 0.4 : 0;
    }
    sceneExtras.visible = show === 'both';
    extraLabels.forEach((l) => { l.el.hidden = show !== 'both'; });
    controls.setDistanceLimits(DISTANCE[show]);
    select(null, false);
    buildHotspots();
    syncControls();
    applyMode();
    applyExplode();
    if (!keepCamera) goPreset('three', instant);
    anchorsDirty = true;
  }

  function target(): THREE.Vector3 {
    const ms = current();
    const b = new THREE.Box3();
    for (const m of ms) { m.holder.updateMatrixWorld(true); b.union(new THREE.Box3().setFromObject(m.holder.children[0])); }
    const c = b.getCenter(new THREE.Vector3());
    if (show === 'both') c.y = 0.18;
    return c;
  }
  function goPreset(p: Preset, instant = false) {
    const t = target();
    controls.goTo(presetPosition(p, t, DISTANCE[show], p === 'three'), t, instant);
  }
  function resetView() { goPreset('three'); }

  // ---------------------------------------------------------------- explode
  function setExplode(v: number, fromKey = false) {
    explodeTarget = THREE.MathUtils.clamp(v, 0, 1);
    if (reducedMotion()) explodeCur = explodeTarget;
    const input = q<HTMLInputElement>('[data-explode]');
    if (input && fromKey) input.value = String(Math.round(explodeTarget * 100));
    syncExplodeOutput();
    applyExplode();
    requestRender(view);
  }
  function syncExplodeOutput() {
    const input = q<HTMLInputElement>('[data-explode]');
    const out = q<HTMLOutputElement>('[data-explode-out]');
    const pct = `${Math.round(explodeTarget * 100)}%`;
    if (out) out.textContent = pct;
    input?.setAttribute('aria-valuetext', pct);
  }
  function applyExplode() {
    const t = ease(explodeCur);
    const seg: number[] = [];
    for (const m of current()) {
      if (m.scan) continue;
      for (const e of m.exploders) {
        e.node.position.copy(e.home).addScaledVector(e.v, t);
        if (t > 0.01) {
          const a = e.centre.clone().add(m.holder.position);
          const b = a.clone().addScaledVector(e.v, 0.001 * t);
          seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
    }
    if (release) applyRelease();
    leaders.geometry.dispose();
    leaders.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    leaders.computeLineDistances();
    leaders.visible = seg.length > 0;
    hotLayer.classList.toggle('show-labels', explodeCur >= 0.999);
    anchorsDirty = true;
  }

  // ---------------------------------------------------------------- spin
  function setSpin(on: boolean) {
    spinning = on && !reducedMotion();
    for (const m of Object.values(models)) for (const p of m?.props ?? []) {
      p.disc.visible = spinning;
      for (const b of p.blades) { const mat = b.material as THREE.Material; mat.transparent = spinning || mat.transparent; mat.opacity = spinning ? 0.3 : 1; }
    }
    q<HTMLButtonElement>('[data-spin]')?.setAttribute('aria-pressed', String(spinning));
    requestRender(view);
  }

  // ---------------------------------------------------------------- release payload (delivery only)
  const G = 9810; // mm/s²
  const FALL = 300; // mm
  const relNodes = () => {
    const d = models.delivery;
    if (!d || d.scan) return null;
    const g = d.holder;
    const horn = g.getObjectByName('latch_horn'), rod = g.getObjectByName('latch_rod'), pay = g.getObjectByName('payload');
    if (!horn || !rod || !pay) return null;
    horn.userData.homeRot ??= horn.rotation.z;
    rod.userData.homeX ??= rod.position.x;
    return { horn, rod, pay, payHome: d.exploders.find((e) => e.node === pay)?.home ?? pay.position.clone() };
  };
  /** Release state at time t (s): horn and rod over 0.3 s, then the box falls 300 mm and bounces once. */
  function releasePose(t: number): { horn: number; rod: number; drop: number } {
    const k = Math.min(1, t / 0.3);
    const horn = (Math.PI / 2) * ease(k), rod = 20 * ease(k);
    let drop = 0;
    const ft = t - 0.3;
    if (ft > 0) {
      const t1 = Math.sqrt((2 * FALL) / G);
      if (ft < t1) drop = 0.5 * G * ft * ft;
      else {
        const v = 0.28 * G * t1;
        const tb = ft - t1;
        const tEnd = (2 * v) / G;
        drop = tb < tEnd ? FALL - (v * tb - 0.5 * G * tb * tb) : FALL;
      }
    }
    return { horn, rod, drop };
  }
  function applyRelease(pose = release ? releasePose(release.t) : { horn: 0, rod: 0, drop: 0 }) {
    const n = relNodes();
    if (!n) return;
    n.horn.rotation.z = n.horn.userData.homeRot + pose.horn;
    n.rod.position.x = n.rod.userData.homeX + pose.rod;
    n.pay.position.y = n.payHome.y + ((n.pay.userData.explode as number[])?.[1] ?? 0) * ease(explodeCur) - pose.drop;
    anchorsDirty = true;
  }
  const captionEl = q<HTMLElement>('[data-release-caption]');
  const stillsEl = q<HTMLElement>('[data-release-stills]');
  const resetBtn = q<HTMLButtonElement>('[data-release-reset]');
  function startRelease() {
    if (show !== 'delivery' || source === 'scan' || release) return;
    setExplode(0, true);
    explodeCur = 0;
    applyExplode();
    if (captionEl) captionEl.hidden = false;
    if (resetBtn) resetBtn.hidden = false;
    if (reducedMotion()) { renderStills(); return; }
    release = { t: 0, landedAt: null };
    requestRender(view);
  }
  function endRelease() {
    release = null;
    applyRelease({ horn: 0, rod: 0, drop: 0 });
    if (captionEl) captionEl.hidden = true;
    if (stillsEl) stillsEl.hidden = true;
    if (resetBtn) resetBtn.hidden = true;
    requestRender(view);
  }
  function renderStills() {
    const r = getRenderer();
    const draw = (name: string, pose: { horn: number; rod: number; drop: number }) => {
      applyRelease(pose);
      updateAnchors();
      view.render(r);
      const c = q<HTMLCanvasElement>(`[data-still="${name}"]`);
      const g = c?.getContext('2d');
      if (!c || !g) return;
      const src = r.domElement;
      const s = Math.max(c.width / src.width, c.height / src.height);
      const w = src.width * s, h = src.height * s;
      g.drawImage(src, (c.width - w) / 2, (c.height - h) / 2, w, h);
    };
    draw('before', { horn: 0, rod: 0, drop: 0 });
    draw('after', { horn: Math.PI / 2, rod: 20, drop: FALL });
    applyRelease({ horn: 0, rod: 0, drop: 0 });
    if (stillsEl) stillsEl.hidden = false;
    requestRender(view);
  }

  // ---------------------------------------------------------------- hotspots, selection, panel
  interface HS { part: string; btn: HTMLButtonElement; anchor: THREE.Vector3; model: ModelKey; occluded: boolean }
  let hs: HS[] = [];
  function buildHotspots() {
    hotLayer.replaceChildren();
    srList.replaceChildren();
    hs = [];
    const keys: ModelKey[] = show === 'both' ? [] : [show];
    for (const key of keys) {
      for (const h of HOTSPOTS[key]) {
        const info = PARTS[key][h.part];
        if (!info) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hotspot';
        btn.tabIndex = -1;
        btn.dataset.part = h.part;
        const label = document.createElement('span');
        label.className = 'hs-label';
        label.textContent = info.name;
        btn.append(label);
        btn.addEventListener('click', () => { controls.markInteracted(); select(selected === h.part ? null : h.part); });
        hotLayer.append(btn);
        hs.push({ part: h.part, btn, anchor: new THREE.Vector3(), model: key, occluded: false });
        const sr = document.createElement('button');
        sr.type = 'button';
        sr.className = 'ctl';
        sr.textContent = info.name;
        sr.setAttribute('aria-pressed', 'false');
        sr.dataset.part = h.part;
        sr.addEventListener('click', () => select(selected === h.part ? null : h.part));
        srList.append(sr);
      }
    }
    // the static part lists: only the model on show
    root.querySelectorAll<HTMLElement>('[data-parts-model]').forEach((ul) => {
      const on = show === 'both' || ul.dataset.partsModel === show;
      ul.hidden = !on;
      const h = ul.previousElementSibling as HTMLElement | null;
      if (h?.classList.contains('parts-h')) h.hidden = !on;
    });
    anchorsDirty = true;
  }
  const tmpBox = new THREE.Box3();
  function updateAnchors() {
    for (const h of hs) {
      const m = models[h.model];
      if (!m) continue;
      const def = HOTSPOTS[h.model].find((x) => x.part === h.part)!;
      if (m.scan) {
        h.anchor.set(def.scan[0], def.scan[1], def.scan[2]).multiplyScalar(0.001);
        m.holder.children[0].localToWorld(h.anchor);
        continue;
      }
      const node = m.holder.getObjectByName(def.node);
      if (!node) continue;
      tmpBox.setFromObject(node);
      h.anchor.set((tmpBox.min.x + tmpBox.max.x) / 2, tmpBox.max.y, (tmpBox.min.z + tmpBox.max.z) / 2);
      h.anchor.x += def.offset[0] * 0.001; h.anchor.y += def.offset[1] * 0.001; h.anchor.z += def.offset[2] * 0.001;
    }
    anchorsDirty = false;
  }
  const ray = new THREE.Raycaster();
  function placeHotspots() {
    if (anchorsDirty) updateAnchors();
    const w = frame.clientWidth, h = frame.clientHeight;
    const doOcclusion = performance.now() - lastOcclusion > 100; // 10 Hz
    if (doOcclusion) lastOcclusion = performance.now();
    const meshes = current().flatMap((m) => m.meshes.filter((x) => (x.material as THREE.Material).visible || mode === 'wire' || mode === 'blueprint'));
    const p = new THREE.Vector3();
    for (const s of hs) {
      p.copy(s.anchor).project(camera);
      const behind = p.z > 1;
      s.btn.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
      if (doOcclusion && !behind) {
        const dir = s.anchor.clone().sub(camera.position);
        const dist = dir.length();
        ray.set(camera.position, dir.normalize());
        ray.far = dist;
        const hit = ray.intersectObjects(meshes, false).find((x) => x.object.userData.partKey !== s.part && !x.object.userData.isDecal);
        s.occluded = Boolean(hit && hit.distance < dist - 0.006);
      }
      s.btn.classList.toggle('is-occluded', behind || s.occluded);
    }
    for (const l of extraLabels) {
      if (l.el.hidden) continue;
      p.copy(l.at).project(camera);
      l.el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
    }
  }

  function select(part: string | null, announceIt = true) {
    selected = part;
    hs.forEach((s) => s.btn.classList.toggle('is-selected', s.part === part));
    srList.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.part === part)));
    const key = selectedModel();
    // outline: OutlinePass on desktop, inverted hull on mobile
    for (const h of hulls) h.removeFromParent();
    hulls = [];
    const nodes = key && part ? models[key]?.parts.get(part) ?? [] : [];
    if (outline) outline.selectedObjects = nodes;
    if (IS_MOBILE && nodes.length) {
      hullMat.uniforms.uColor.value.copy(theme.signal);
      for (const n of nodes) n.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m.userData.isDecal || m.name.endsWith('_blur')) return;
        const hm = new THREE.Mesh(m.geometry, hullMat);
        hm.raycast = () => {};
        m.add(hm);
        hulls.push(hm);
      });
    }
    // panel
    if (part && key) {
      const info = PARTS[key][part];
      panel.name.textContent = info.name;
      panel.job.textContent = info.job;
      panel.spec.textContent = info.spec;
      panel.spec.hidden = !info.spec;
      panel.photo.hidden = !photos[info.photo];
      panel.photo.dataset.photo = info.photo;
      panel.detail.hidden = false;
      if (announceIt) announce(`${info.name}. ${info.job}`);
    } else {
      panel.detail.hidden = true;
    }
    applyMode();
  }
  panel.photo.addEventListener('click', () => {
    const p = photos[panel.photo.dataset.photo ?? ''];
    if (p) openLightbox(p.src, p.alt, panel.photo);
  });
  function announce(text: string) {
    if (!announceEl) return;
    announceEl.textContent = '';
    window.setTimeout(() => { announceEl.textContent = text; }, 40);
  }

  // click on a part in the canvas selects it (ignoring drags)
  let down: { x: number; y: number } | null = null;
  host.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  host.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || show === 'both') { down = null; return; }
    down = null;
    const r = host.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    ray.far = Infinity;
    const hit = ray.intersectObjects(current().flatMap((m) => m.meshes), false)[0];
    const part = hit?.object.userData.partKey as string | undefined;
    if (part && PARTS[show as ModelKey]?.[part]) select(selected === part ? null : part);
  });

  // ---------------------------------------------------------------- view
  view = {
    host, frame,
    label: 'Interactive 3D model of the SkyRelief delivery drone. Use the part list next to it to explore its parts.',
    camera, controls,
    update(dt) {
      let moving = controls.update(dt, true);
      if (explodeCur !== explodeTarget) {
        const step = dt / 0.6;
        explodeCur = explodeTarget > explodeCur ? Math.min(explodeTarget, explodeCur + step) : Math.max(explodeTarget, explodeCur - step);
        applyExplode();
        moving = true;
      }
      if (spinning) {
        for (const m of current()) for (const p of m.props) p.node.rotation.y += p.dir * 26 * dt;
        moving = true;
      }
      if (release) {
        release.t += dt;
        applyRelease();
        const done = release.t > 0.3 + Math.sqrt((2 * FALL) / G) + 0.14;
        if (done && release.landedAt === null) release.landedAt = release.t;
        if (release.landedAt !== null && release.t - release.landedAt > 2) endRelease();
        moving = true;
      }
      return moving;
    },
    render(r) {
      placeHotspots();
      if (IS_MOBILE) hullMat.uniforms.uRes.value.set(r.domElement.width / r.getPixelRatio(), r.domElement.height / r.getPixelRatio());
      if (!IS_MOBILE && selected) {
        const w = r.domElement.width / r.getPixelRatio(), h = r.domElement.height / r.getPixelRatio();
        if (!composer) {
          composer = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType }));
          composer.addPass(new RenderPass(scene, camera));
          outline = new OutlinePass(new THREE.Vector2(w, h), scene, camera);
          outline.edgeStrength = 8;
          outline.edgeGlow = 0;
          outline.edgeThickness = 1;
          outline.pulsePeriod = 0;
          outline.visibleEdgeColor.copy(theme.signal);
          outline.hiddenEdgeColor.copy(theme.signal).multiplyScalar(0.6);
          composer.addPass(outline);
          composer.addPass(new OutputPass());
          const key = selectedModel();
          outline.selectedObjects = key ? models[key]?.parts.get(selected) ?? [] : [];
        }
        const key = `${w}x${h}@${r.getPixelRatio()}`;
        if (composer.userKey !== key) { composer.setPixelRatio(r.getPixelRatio()); composer.setSize(w, h); composer.userKey = key; }
        composer.render();
      } else {
        r.render(scene, camera);
      }
    },
    dispose() {
      disposeTree(scene);
      env.dispose();
      composer?.dispose();
      composer = null; outline = null;
      models = {};
    },
    async restore() { await build(false); },
    fallback() {
      host.hidden = true;
      hotLayer.hidden = true;
      poster.hidden = false;
      q<HTMLElement>('[data-controls]')?.setAttribute('hidden', '');
    },
  };

  await build(true);
  register(view);
  document.addEventListener('sr:theme', () => {
    theme = readTheme();
    if (scene && grid50) {
      const vis = grid50.visible;
      scene.remove(grid50);
      grid50.geometry.dispose();
      (grid50.material as THREE.Material).dispose();
      grid50 = makeGrid50();
      grid50.visible = vis;
      scene.add(grid50);
    }
    applyMode();
    for (const m of Object.values(models)) if (m) for (const l of m.edges ?? []) (l.material as THREE.LineBasicMaterial).color.copy(l.userData.signal ? theme.signal : theme.ink);
    (leaders.material as THREE.LineDashedMaterial).color.copy(theme.ink2);
    outline?.visibleEdgeColor.copy(theme.signal);
    requestRender(view);
  });

  // ---------------------------------------------------------------- control rail
  function syncControls() {
    root.querySelectorAll<HTMLButtonElement>('[data-model]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.model === show)));
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
    const spec = source === 'spec';
    const rel = q<HTMLButtonElement>('[data-release]');
    if (rel) rel.hidden = show !== 'delivery' || !spec;
    const ex = q<HTMLInputElement>('[data-explode]');
    if (ex) ex.disabled = !spec;
    const spin = q<HTMLButtonElement>('[data-spin]');
    if (spin) spin.hidden = reducedMotion();
    const src = q<HTMLButtonElement>('[data-source]');
    const hasScan = show !== 'both' && Boolean(urls[`${show}Scan`]);
    if (src) { src.hidden = !hasScan; src.textContent = `Model: ${spec ? 'Built from specs' : '3D scan'}`; }
    const label = show === 'both' ? 'Interactive 3D models of both SkyRelief drones side by side at true scale, with a 1 m scale bar and an A4 sheet for comparison.'
      : `Interactive 3D model of the SkyRelief ${show} drone. Use the part list next to it to explore its parts.`;
    view.label = label;
    getRenderer().domElement.setAttribute('aria-label', label);
  }

  // radio groups: arrow keys move the choice
  root.querySelectorAll<HTMLElement>('[role="radiogroup"]').forEach((group) => {
    group.addEventListener('keydown', (e) => {
      const btns = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
      const i = btns.indexOf(document.activeElement as HTMLButtonElement);
      if (i < 0) return;
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = btns[(i + d + btns.length) % btns.length];
      n.focus();
      n.click();
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-model]').forEach((b) => b.addEventListener('click', async () => {
    controls.markInteracted();
    const next = b.dataset.model as Show;
    if (next === show) return;
    endRelease();
    show = next;
    if (source === 'scan') { source = 'spec'; await rebuildModels(); }
    applyShow();
  }));
  root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => { controls.markInteracted(); goPreset(b.dataset.view as Preset); }));
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => { controls.markInteracted(); mode = b.dataset.mode as Mode; syncControls(); applyMode(); }));
  q<HTMLInputElement>('[data-explode]')?.addEventListener('input', (e) => { controls.markInteracted(); endRelease(); setExplode(Number((e.target as HTMLInputElement).value) / 100); });
  q<HTMLButtonElement>('[data-spin]')?.addEventListener('click', () => { controls.markInteracted(); setSpin(!spinning); });
  q<HTMLButtonElement>('[data-release]')?.addEventListener('click', () => { controls.markInteracted(); startRelease(); });
  resetBtn?.addEventListener('click', () => endRelease());
  q<HTMLButtonElement>('[data-zoom="in"]')?.addEventListener('click', () => controls.zoom(0.8));
  q<HTMLButtonElement>('[data-zoom="out"]')?.addEventListener('click', () => controls.zoom(1.25));
  q<HTMLButtonElement>('[data-reset]')?.addEventListener('click', () => { controls.markInteracted(); resetView(); });

  async function rebuildModels() {
    for (const k of ['delivery', 'scout'] as const) {
      const old = models[k];
      if (old) { scene.remove(old.holder); disposeTree(old.holder); }
      const m = await loadModel(k, source === 'scan' && k === show && Boolean(urls[`${k}Scan`]));
      models[k] = m;
      scene.add(m.holder);
    }
    if (spinning) setSpin(true);
  }
  q<HTMLButtonElement>('[data-source]')?.addEventListener('click', async () => {
    controls.markInteracted();
    endRelease();
    setExplode(0, true);
    source = source === 'spec' ? 'scan' : 'spec';
    await rebuildModels();
    applyShow();
  });

  // ---- AR: only where it can work, never on desktop; we never ask for the camera ourselves
  const arBtn = q<HTMLButtonElement>('[data-ar]');
  if (arBtn && IS_MOBILE) {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const quickLook = ios && document.createElement('a').relList.supports('ar');
    const android = /Android/i.test(navigator.userAgent);
    const xr = (navigator as Navigator & { xr?: { isSessionSupported(m: string): Promise<boolean> } }).xr;
    const xrOk = xr ? await xr.isSessionSupported('immersive-ar').catch(() => false) : false;
    const usdzFor = (k: ModelKey) => urls[`${k}Usdz`];
    const can = () => show !== 'both' && ((quickLook && Boolean(usdzFor(show))) || android || xrOk);
    const sync = () => { arBtn.hidden = !can(); };
    sync();
    root.querySelectorAll('[data-model]').forEach((b) => b.addEventListener('click', sync));
    arBtn.addEventListener('click', async () => {
      if (show === 'both') return;
      await import('@google/model-viewer');
      const mv = document.createElement('model-viewer') as HTMLElement & { activateAR(): Promise<void>; canActivateAR: boolean };
      mv.setAttribute('src', new URL(urls[show], location.href).href);
      if (usdzFor(show)) mv.setAttribute('ios-src', new URL(usdzFor(show), location.href).href);
      mv.setAttribute('ar', '');
      mv.setAttribute('ar-modes', 'webxr scene-viewer quick-look');
      mv.setAttribute('ar-scale', 'fixed');
      mv.setAttribute('alt', `3D model of the SkyRelief ${show} drone`);
      mv.style.cssText = 'position:fixed;inline-size:1px;block-size:1px;inset-block-start:0;inset-inline-start:0;opacity:0;pointer-events:none';
      document.body.append(mv);
      const go = () => { mv.activateAR().catch(() => { showHint(hint, 'ar-fail', "AR isn't available on this device."); }); };
      mv.addEventListener('load', go, { once: true });
      window.setTimeout(() => mv.remove(), 120000);
    });
  }

  syncExplodeOutput();
  syncControls();
  // ready: swap the poster for the canvas
  host.hidden = false;
  host.classList.add('is-ready');
  poster.hidden = true;
  requestRender(view);
}
