// Builds every Skylab Dynamics logo file from assets/brand/skylab-logo-original.png.
// Run once after changing the artwork: `npm run brand`. Outputs are committed.
//
//   a. Background removal: luminance > 0.75 becomes transparent, every kept pixel is navy,
//      so no cream fringe can survive (alpha only, colour constant).
//   b. Vectorise: the lettering is filled in, the tick marks are lifted out, the body is made
//      symmetric (average of each pixel and its mirror), upscaled 4x with Lanczos, and the
//      left half is traced with potrace as straight-sided polygons (alphaMax 0). The right half
//      is the exact mirror of the left, so the mark is symmetric to the last decimal.
//      Tick marks are redrawn as straight strokes from coordinates measured on the original
//      (mirrored pairs averaged). Each tick has two strokes: one that scales with the logo
//      (the original's 1.35-unit hairline) and one fixed at 1.5 CSS px (non-scaling), so a
//      tick is never thinner than 1.5 px at 64 px or any other display size.
//   c. skylab-logo-full.svg (lettering knocked out with Archivo wdth 112 wght 700, +0.06em)
//      and skylab-mark.svg (wings solid). Both draw in currentColor.
//   d. Transparent PNGs, 512 and 1024 px wide, navy #1B2140 and reversed #EAF2EE.
//   e. Favicons and the apple-touch icon.

import sharp from 'sharp';
import potrace from 'potrace';
import * as fontkit from 'fontkit';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const ORIGINAL = path.join(ROOT, 'assets/brand/skylab-logo-original.png');
const OUT = path.join(ROOT, 'src/assets/brand');
const PUBLIC_BRAND = path.join(ROOT, 'public/brand');
const PUBLIC = path.join(ROOT, 'public');
const PREVIEW = process.env.BRAND_PREVIEW_DIR || null; // optional fringe-check renders

const NAVY = '#1B2140';
const REVERSED = '#EAF2EE';
const NIGHT = '#0A0F0D';
const SCALE = 4; // upscale factor before tracing
const AXIS = 240; // vertical symmetry axis of the 480 px original (continuous coordinates)

await fs.mkdir(OUT, { recursive: true });
await fs.mkdir(PUBLIC_BRAND, { recursive: true });

// ---------------------------------------------------------------- a. clean raster
const { data, info } = await sharp(ORIGINAL).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;
const N = W * H;
const lum = new Float32Array(N);
for (let i = 0; i < N; i++) {
  lum[i] = (0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2]) / 255;
}
const sorted = Float32Array.from(lum).sort();
const lNavy = sorted[Math.floor(N * 0.03)]; // darkest few percent = the mark's flat navy
const border = [];
for (let x = 0; x < W; x++) border.push(lum[x], lum[(H - 1) * W + x]);
for (let y = 0; y < H; y++) border.push(lum[y * W], lum[y * W + W - 1]);
border.sort((a, b) => a - b);
const lBg = border[Math.floor(border.length / 2)];
const coverage = new Float32Array(N);
for (let i = 0; i < N; i++) {
  coverage[i] = lum[i] > 0.75 ? 0 : Math.min(1, Math.max(0, (lBg - lum[i]) / (lBg - lNavy)));
}
console.log(`luminance: navy ${lNavy.toFixed(3)}, background ${lBg.toFixed(3)}`);

const rgba = (cov, hex) => {
  const [r, g, b] = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16));
  const buf = Buffer.alloc(cov.length * 4);
  for (let i = 0; i < cov.length; i++) {
    buf[i * 4] = r; buf[i * 4 + 1] = g; buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = Math.round(cov[i] * 255);
  }
  return buf;
};
await sharp(rgba(coverage, NAVY), { raw: { width: W, height: H, channels: 4 } })
  .png().toFile(path.join(OUT, 'skylab-logo-clean.png'));

if (PREVIEW) {
  // 400% crops of the wing tip and lettering on black and white, to check for fringe.
  await fs.mkdir(PREVIEW, { recursive: true });
  for (const [name, bg] of [['on-black', '#000000'], ['on-white', '#FFFFFF']]) {
    await sharp(rgba(coverage, NAVY), { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: 60, top: 200, width: 160, height: 80 })
      .resize({ width: 640, kernel: 'nearest' })
      .flatten({ background: bg })
      .png().toFile(path.join(PREVIEW, `clean-${name}.png`));
  }
}

// ---------------------------------------------------------------- helpers
function label(mask, w, h) {
  const lab = new Int32Array(w * h);
  const comps = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || lab[s]) continue;
    const id = comps.length + 1;
    const c = { id, area: 0, x0: w, y0: h, x1: 0, y1: 0, touchesEdge: false, pixels: [] };
    lab[s] = id; stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      const x = p % w, y = (p / w) | 0;
      c.area++; c.pixels.push(p);
      c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x + 1);
      c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y + 1);
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) c.touchesEdge = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (mask[q] && !lab[q]) { lab[q] = id; stack.push(q); }
      }
    }
    comps.push(c);
  }
  return comps;
}
const dilate = (pixels, w, h, r = 1) => {
  const out = new Set();
  for (const p of pixels) {
    const x = p % w, y = (p / w) | 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.add(ny * w + nx);
    }
  }
  return out;
};

// ---------------------------------------------------------------- b. body raster
const body = Float32Array.from(coverage);

// Fill the knocked-out lettering: enclosed light shapes in the wing band (y 230-265).
const light = lum.map((v) => (v > 0.5 ? 1 : 0));
const letterComps = label(light, W, H).filter((c) => !c.touchesEdge && c.y0 >= 230 && c.y1 <= 265 && c.x0 >= 60 && c.x1 <= 420);
let letterBox = null;
for (const c of letterComps) {
  for (const p of dilate(c.pixels, W, H, 1)) body[p] = 1;
  letterBox = letterBox
    ? { x0: Math.min(letterBox.x0, c.x0), x1: Math.max(letterBox.x1, c.x1), y0: Math.min(letterBox.y0, c.y0), y1: Math.max(letterBox.y1, c.y1) }
    : { x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1 };
}
console.log(`lettering: ${letterComps.length} shapes filled`, letterBox);

// Lift out the tick marks: small dark shapes outside the fuselage column (x 205-276).
const dark = body.map((v) => (v > 0.35 ? 1 : 0));
const tickComps = label(dark, W, H).filter((c) => c.area < 150 && !(c.x0 >= 205 && c.x1 <= 276));
for (const c of tickComps) for (const p of dilate(c.pixels, W, H, 1)) body[p] = 0;
console.log(`tick marks lifted out: ${tickComps.length} shapes`);

// Symmetrise: average each pixel with its mirror about x = 240.
const sym = new Float32Array(N);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  sym[y * W + x] = (body[y * W + x] + body[y * W + (W - 1 - x)]) / 2;
}

// Upscale 4x (Lanczos), keep the left half plus 1 px of overlap, and trace.
const grey = Buffer.alloc(N);
for (let i = 0; i < N; i++) grey[i] = Math.round(255 * (1 - sym[i]));
const big = await sharp(grey, { raw: { width: W, height: H, channels: 1 } })
  .resize({ width: W * SCALE, height: H * SCALE, kernel: 'lanczos3' })
  .extractChannel(0)
  .raw().toBuffer();
if (big.length !== W * SCALE * H * SCALE) throw new Error('unexpected channel count after upscaling');
const cut = (AXIS + 1) * SCALE;
for (let y = 0; y < H * SCALE; y++) for (let x = cut; x < W * SCALE; x++) big[y * W * SCALE + x] = 255;
const bigPng = await sharp(big, { raw: { width: W * SCALE, height: H * SCALE, channels: 1 } }).png().toBuffer();

const tracer = new potrace.Potrace({ threshold: 128, alphaMax: 0, optCurve: false, turdSize: 24, blackOnWhite: true });
await new Promise((resolve, reject) => tracer.loadImage(bigPng, (err) => (err ? reject(err) : resolve())));
tracer.getPathTag(); // runs the trace
const leftPolys = tracer._pathlist.map((p) => p.curve.vertex.map((v) => [v.x / SCALE, v.y / SCALE]));

// Drop vertices that sit on a straight line between their neighbours (< 0.12 units off).
function simplify(poly, tol = 0.12) {
  let pts = poly.slice();
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const d = len === 0 ? 0 : Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / len;
      if (d < tol) { pts.splice(i, 1); changed = true; break; }
    }
  }
  return pts;
}
const polysLeft = leftPolys.map((p) => simplify(p));
const polysRight = polysLeft.map((p) => p.map(([x, y]) => [2 * AXIS - x, y]).reverse());
const polys = [...polysLeft, ...polysRight];

const r2 = (n) => Math.round(n * 100) / 100;
// Compact path writer: absolute points are rounded to one decimal first, then written as
// relative commands, so rounding never accumulates and mirrored halves stay exact.
const r1 = (n) => Math.round(n * 10) / 10;
const num = (n) => {
  const t = (Math.round(n * 10) / 10).toString();
  return t.replace(/^(-?)0\./, '$1.');
};
function writePath(cmds) {
  let d = '';
  let cx = 0, cy = 0, sx = 0, sy = 0;
  const pair = (x, y) => `${num(x)}${y < 0 ? '' : ' '}${num(y)}`;
  for (const { c, pts } of cmds) {
    const p = pts.map(([x, y]) => [r1(x), r1(y)]);
    if (c === 'M') {
      d += 'M' + pair(p[0][0], p[0][1]).replace(/^ /, '');
      [cx, cy] = p[0]; [sx, sy] = p[0];
    } else if (c === 'Z') {
      d += 'z'; [cx, cy] = [sx, sy];
    } else if (c === 'L') {
      const dx = r1(p[0][0] - cx), dy = r1(p[0][1] - cy);
      if (dx === 0 && dy === 0) continue;
      d += dy === 0 ? 'h' + num(dx) : dx === 0 ? 'v' + num(dy) : 'l' + pair(dx, dy);
      [cx, cy] = p[0];
    } else { // Q or C
      d += c.toLowerCase() + p.map(([x, y]) => pair(r1(x - cx), r1(y - cy))).join(' ');
      [cx, cy] = p[p.length - 1];
    }
  }
  return d.replace(/ -/g, '-').replace(/([a-z]) /g, '$1');
}
function polyPath(list) {
  const cmds = [];
  for (const pts of list) {
    cmds.push({ c: 'M', pts: [pts[0]] });
    for (let i = 1; i < pts.length; i++) cmds.push({ c: 'L', pts: [pts[i]] });
    cmds.push({ c: 'Z', pts: [] });
  }
  return writePath(cmds);
}
const bodyD = polyPath(polys);

// ---------------------------------------------------------------- tick marks
// Measured on the original (continuous px coordinates). Pairs are mirrored about x = 240.
const mirrored = [
  [[146.55, 163.9], [187.15, 199.8]], // upper diagonal ray
  [[150.8, 181], [150.8, 208]], // upper vertical bracket
  [[150.8, 285], [150.8, 295]], // lower vertical bracket
  [[184.25, 299.8], [160.05, 321.55]], // lower diagonal ray
  [[157.05, 323.55], [153.25, 326.75]], // short tick at the end of the lower ray
  [[167.5, 325.8], [202, 325.8]], // bottom bracket
];
const single = [ // the small measuring marks at the upper right ("T" marks), right side only
  [[288.25, 151], [288.25, 177.25]],
  [[285, 166.75], [291.5, 166.75]],
  [[275, 177.25], [288.25, 177.25]],
  [[281.25, 175], [281.25, 180.5]],
];
const ticks = [...mirrored, ...mirrored.map((s) => s.map(([x, y]) => [2 * AXIS - x, y])), ...single];
const tickD = writePath(ticks.flatMap(([a, b]) => [{ c: 'M', pts: [a] }, { c: 'L', pts: [b] }]));

// ---------------------------------------------------------------- viewBox
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
for (const p of polys) for (const [x, y] of p) {
  minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
}
const half = Math.ceil(Math.max(AXIS - minX, maxX - AXIS) + 0.5);
const vb = { x: AXIS - half, y: Math.floor(minY - 0.5), w: half * 2, h: Math.ceil(maxY + 0.5) - Math.floor(minY - 0.5) };
const viewBox = `${vb.x} ${vb.y} ${vb.w} ${vb.h}`;
console.log('viewBox', viewBox);

// ---------------------------------------------------------------- c. lettering
const font = fontkit.openSync(path.join(ROOT, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'))
  .getVariation({ wdth: 112, wght: 700 });
// Size and position matched to the original lettering: cap height 13.25 px (the original's
// two words measure 14 and 12.5 px), baseline y = 254, and each word starts 40 px from the
// axis (the original's inner gaps are 43 and 38 px), so both words hug the fuselage equally.
const CAP = 13.25;
const BASELINE = 254;
const INNER_GAP = 40;
const size = CAP / (font.glyphForCodePoint(72).bbox.maxY / font.unitsPerEm);
const s = size / font.unitsPerEm;
function wordPath(text, anchor, side) {
  const run = font.layout(text);
  const spacing = 0.06 * font.unitsPerEm;
  let pen = 0, inkMin = Infinity, inkMax = -Infinity;
  run.glyphs.forEach((g, i) => {
    inkMin = Math.min(inkMin, pen + g.bbox.minX); inkMax = Math.max(inkMax, pen + g.bbox.maxX);
    pen += run.positions[i].xAdvance + spacing;
  });
  const ox = side === 'end' ? anchor - inkMax * s : anchor - inkMin * s;
  pen = 0;
  const cmds = [];
  const map = { moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' };
  run.glyphs.forEach((g, i) => {
    for (const { command, args } of g.path.commands) {
      const pts = [];
      for (let k = 0; k < args.length; k += 2) pts.push([ox + (pen + args[k]) * s, BASELINE - args[k + 1] * s]);
      cmds.push({ c: map[command], pts });
    }
    pen += run.positions[i].xAdvance + spacing;
  });
  return { d: writePath(cmds), x0: ox + inkMin * s, x1: ox + inkMax * s };
}
const skylab = wordPath('SKYLAB', AXIS - INNER_GAP, 'end');
const dynamics = wordPath('DYNAMICS', AXIS + INNER_GAP, 'start');
console.log(`lettering: ${size.toFixed(2)} px Archivo; SKYLAB x ${skylab.x0.toFixed(1)}-${skylab.x1.toFixed(1)}, DYNAMICS x ${dynamics.x0.toFixed(1)}-${dynamics.x1.toFixed(1)}`);

// ---------------------------------------------------------------- SVG documents
const tickGroup = `<g fill="none" stroke="currentColor"><path stroke-width="1.35" d="${tickD}"/><path stroke-width="1.5" vector-effect="non-scaling-stroke" d="${tickD}"/></g>`;
const svgOpen = (title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="currentColor" role="img" aria-label="${title}"><title>${title}</title>`;
const markSvg = `${svgOpen('Skylab Dynamics')}<path d="${bodyD}"/>${tickGroup}</svg>\n`;
const fullSvg = `${svgOpen('Skylab Dynamics')}<mask id="skylab-knockout" maskUnits="userSpaceOnUse" x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}"><rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="#fff"/><path fill="#000" d="${skylab.d}${dynamics.d}"/></mask><path mask="url(#skylab-knockout)" d="${bodyD}"/>${tickGroup}</svg>\n`;
const markNoTicks = `${svgOpen('Skylab Dynamics')}<path d="${bodyD}"/></svg>\n`;

await fs.writeFile(path.join(OUT, 'skylab-mark.svg'), markSvg);
await fs.writeFile(path.join(OUT, 'skylab-logo-full.svg'), fullSvg);
await fs.writeFile(path.join(OUT, 'brand.json'), JSON.stringify({ viewBox: vb, cap: CAP, fontSize: r2(size) }, null, 2) + '\n');
for (const [name, svg] of [['skylab-mark.svg', markSvg], ['skylab-logo-full.svg', fullSvg]]) {
  const kb = Buffer.byteLength(svg) / 1024;
  console.log(`${name}: ${kb.toFixed(1)} KB${kb >= 12 ? '  (over the 12 KB budget!)' : ''}`);
  if (kb >= 12) process.exitCode = 1;
}

// ---------------------------------------------------------------- d. PNG exports
const colour = (svg, hex) => svg.replaceAll('currentColor', hex);
const sized = (svg, width) => svg.replace('<svg ', `<svg width="${width}" height="${Math.round((width * vb.h) / vb.w)}" `);
async function png(svg, width, file) {
  await sharp(Buffer.from(sized(svg, width))).png({ compressionLevel: 9 }).toFile(file);
}
const pngs = [];
for (const [variant, svg] of [['skylab-logo-full', fullSvg], ['skylab-mark', markSvg]]) {
  for (const [tone, hex] of [['navy', NAVY], ['reversed', REVERSED]]) {
    for (const width of [512, 1024]) {
      const file = `${variant}-${tone}-${width}.png`;
      await png(colour(svg, hex), width, path.join(OUT, file));
      pngs.push(file);
    }
  }
}

// ---------------------------------------------------------------- e. favicons
const faviconSvg = markSvg
  .replace('role="img" aria-label="Skylab Dynamics">', 'role="img" aria-label="Skylab Dynamics"><style>svg{color:#1B2140}@media (prefers-color-scheme:dark){svg{color:#EAF2EE}}</style>');
await fs.writeFile(path.join(PUBLIC, 'favicon.svg'), faviconSvg);
async function squareIcon(svg, px, inner, bg, file) {
  const width = Math.floor(inner * Math.min(1, vb.w / vb.h)); // fit the longer side into `inner`
  const art = await sharp(Buffer.from(sized(svg, width))).png().toBuffer();
  const meta = await sharp(art).metadata();
  await sharp({ create: { width: px, height: px, channels: 4, background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: art, left: Math.round((px - meta.width) / 2), top: Math.round((px - meta.height) / 2) }])
    .png({ compressionLevel: 9 }).toFile(file);
}
await squareIcon(colour(markSvg, NAVY), 32, 32, null, path.join(PUBLIC, 'favicon-32.png'));
await squareIcon(colour(markNoTicks, NAVY), 16, 16, null, path.join(PUBLIC, 'favicon-16.png')); // ticks turn to mush at 16 px
await squareIcon(colour(markSvg, REVERSED), 180, 108, NIGHT, path.join(PUBLIC, 'apple-touch-icon.png')); // 20% padding

// ---------------------------------------------------------------- copy to public/brand
for (const file of ['skylab-mark.svg', 'skylab-logo-full.svg', ...pngs]) {
  await fs.copyFile(path.join(OUT, file), path.join(PUBLIC_BRAND, file));
}
console.log(`wrote ${pngs.length} PNGs, 2 SVGs and the favicons`);
