// Builds the 3D models once, at build time: runs src/three/models.ts in Node (type stripping, Node 22.18+),
// exports each drone with three's GLTFExporter, compresses it with Draco (gltf-transform) and writes
// public/models/{delivery,scout}.glb. It also tries USDZ for iOS AR; if that fails, the AR button on
// iOS stays hidden until the file exists (see docs/3D-SCAN-HOWTO.md for the manual route).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'models');
const LIMIT = 1.2 * 1024 * 1024;

// ---- minimal DOM polyfill for GLTFExporter's binary path (Blob is native; FileReader isn't)
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    result = null;
    onload = null;
    onloadend = null;
    onerror = null;
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onload?.({ target: this });
        this.onloadend?.({ target: this });
      }, (err) => this.onerror?.(err));
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buf).toString('base64')}`;
        this.onload?.({ target: this });
        this.onloadend?.({ target: this });
      }, (err) => this.onerror?.(err));
    }
  };
}

const { buildDelivery, buildScout } = await import(pathToFileURL(path.join(ROOT, 'src', 'three', 'models.ts')).href);
const THREE = await import('three');
const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
const { USDZExporter } = await import('three/examples/jsm/exporters/USDZExporter.js');
const { NodeIO } = await import('@gltf-transform/core');
const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
const { dedup, prune, draco } = await import('@gltf-transform/functions');
const draco3d = (await import('draco3dgltf')).default;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
fs.mkdirSync(OUT, { recursive: true });

function exportGlb(object) {
  const scene = new THREE.Scene();
  scene.add(object);
  scene.updateMatrixWorld(true);
  return new Promise((resolve, reject) => {
    new GLTFExporter().parse(scene, (res) => resolve(new Uint8Array(res)), reject, { binary: true, onlyVisible: false });
  });
}

const report = [];
for (const [name, build] of [['delivery', buildDelivery], ['scout', buildScout]]) {
  const model = build();
  let meshes = 0, tris = 0;
  model.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  const raw = await exportGlb(model);
  const doc = await io.readBinary(raw);
  await doc.transform(
    dedup(),
    prune({ keepLeaves: true, keepExtras: true }),
    draco({ method: 'edgebreaker', encodeSpeed: 5, decodeSpeed: 5, quantizePosition: 14, quantizeNormal: 10 }),
  );
  const glb = await io.writeBinary(doc);
  const file = path.join(OUT, `${name}.glb`);
  fs.writeFileSync(file, glb);
  const row = { name, meshes, triangles: Math.round(tris), raw: raw.byteLength, draco: glb.byteLength };
  if (glb.byteLength > LIMIT) throw new Error(`${name}.glb is ${kb(glb.byteLength)}, over the 1.2 MB limit`);

  // USDZ for iOS Quick Look (no textures in the model, so no canvas is needed)
  try {
    const usdz = await new USDZExporter().parseAsync(build(), { quickLookCompatible: true });
    fs.writeFileSync(path.join(OUT, `${name}.usdz`), Buffer.from(usdz));
    row.usdz = usdz.byteLength;
  } catch (err) {
    row.usdz = `failed: ${err.message}`;
    try { fs.unlinkSync(path.join(OUT, `${name}.usdz`)); } catch { /* none */ }
  }
  report.push(row);
}

for (const r of report) {
  console.log(`[models] ${r.name}: ${r.meshes} meshes, ${r.triangles} triangles; GLB ${kb(r.raw)} -> ${kb(r.draco)} with Draco; USDZ ${typeof r.usdz === 'number' ? kb(r.usdz) : r.usdz}`);
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
