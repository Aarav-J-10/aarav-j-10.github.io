// Generates everything in public/ that comes from source files, before `astro build`:
//   public/og/*.png            Open Graph images (1200 x 630)
//   public/press-kit/...       team portraits, photo and logo ZIPs, the original artwork, the letter template (.docx)
//   public/data/*.csv          the build log and drop-error data (linked from the evidence locker)
//   public/docs/*              copied from docs/
//   public/models/*.glb|usdz   rebuilt by scripts/build-models.mjs when src/three/models.ts changed
// Photos are re-encoded with sharp, which drops EXIF (including any location data).
import fs from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import * as fontkit from 'fontkit';
import { zipSync } from 'fflate';
import { Document, Packer, Paragraph, TextRun, AlignmentType } from 'docx';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...p) => path.join(ROOT, ...p);
const PUB = (...p) => P('public', ...p);
const facts = JSON.parse(await fs.readFile(P('src/data/facts.json'), 'utf8'));
const t0 = Date.now();
const log = (...a) => console.log('[prebuild]', ...a);
await Promise.all(['og', 'press-kit/team', 'data', 'docs'].map((d) => fs.mkdir(PUB(d), { recursive: true })));
// a fresh list of omitted TODOs for this build (scripts/postbuild.mjs prints it)
await fs.rm(P('.astro', 'omitted-todos.jsonl'), { force: true });

// ------------------------------------------------------------------ docs and data
for (const f of await fs.readdir(P('docs'))) await fs.copyFile(P('docs', f), PUB('docs', f));
for (const f of ['build-log.csv', 'drop-error.csv']) await fs.copyFile(P('src/data', f), PUB('data', f));

// ------------------------------------------------------------------ text as paths (no system fonts needed)
const archivo = fontkit.openSync(P('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'));
const mono = fontkit.openSync(P('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2'));
function textPath(font, text, x, baseline, size, tracking = 0) {
  const run = font.layout(text);
  const s = size / font.unitsPerEm;
  let pen = 0, d = '';
  const f = (n) => Math.round(n * 10) / 10;
  run.glyphs.forEach((g, i) => {
    for (const { command, args } of g.path.commands) {
      const pts = [];
      for (let k = 0; k < args.length; k += 2) pts.push(`${f(x + (pen + args[k]) * s)} ${f(baseline - args[k + 1] * s)}`);
      d += { moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' }[command] + pts.join(' ');
    }
    pen += run.positions[i].xAdvance + tracking * font.unitsPerEm;
  });
  return { d, width: pen * s };
}

// ------------------------------------------------------------------ Open Graph images
const W = 1200, H = 630, PANEL = 640;
const BG = '#0A0F0D', INK = '#EAF2EE', INK2 = '#A9BBB3', LINE = '#24322C';
const markSvg = await fs.readFile(P('src/assets/brand/skylab-mark.svg'), 'utf8');
const markVb = markSvg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
const MARK_W = 72, MARK_H = Math.round((MARK_W * markVb[3]) / markVb[2]);
const markInner = markSvg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[^<]*<\/title>/, '').replaceAll('currentColor', INK);
// crop the hero photo like the page does (object-position 58% 45%)
const heroMeta = await sharp(P('src/assets/photos/drone-built.jpg')).metadata();
const heroScale = Math.max((W - PANEL) / heroMeta.width, H / heroMeta.height);
const hw = Math.round(heroMeta.width * heroScale), hh = Math.round(heroMeta.height * heroScale);
const heroCrop = await sharp(P('src/assets/photos/drone-built.jpg')).resize(hw, hh)
  .extract({ left: Math.round((hw - (W - PANEL)) * 0.58), top: Math.round((hh - H) * 0.45), width: W - PANEL, height: H }).toBuffer();
const bold = archivo.getVariation({ wdth: 112, wght: 750 });
const regular = archivo.getVariation({ wdth: 100, wght: 420 });
const pages = { home: '', evidence: 'EVIDENCE LOCKER', technology: 'TECHNOLOGY', partners: 'PARTNERS', 'press-kit': 'PRESS KIT' };
for (const [name, kicker] of Object.entries(pages)) {
  const x = 56;
  const l1 = textPath(bold, 'SkyRelief', x, 372, 100);
  const l2 = textPath(bold, 'Sentinel', x, 470, 100);
  const sub = textPath(regular, 'Built and tested by students in Ahmedabad', x, 548, 27);
  const k = kicker ? textPath(mono, kicker, x, 268, 20, 0.08) : null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${PANEL}" height="${H}" fill="${BG}"/>
<rect x="${PANEL - 1}" width="1" height="${H}" fill="${LINE}"/>
<svg x="56" y="56" width="${MARK_W}" height="${MARK_H}" viewBox="${markVb.join(' ')}" fill="${INK}">${markInner}</svg>
${k ? `<path fill="${INK2}" d="${k.d}"/>` : ''}
<path fill="${INK}" d="${l1.d}${l2.d}"/>
<path fill="${INK2}" d="${sub.d}"/>
</svg>`;
  if (sub.width > PANEL - 2 * x) throw new Error(`OG subline too wide: ${sub.width}`);
  await sharp({ create: { width: W, height: H, channels: 3, background: BG } })
    .composite([{ input: heroCrop, left: PANEL, top: 0 }, { input: Buffer.from(svg), left: 0, top: 0 }])
    .png({ compressionLevel: 9, palette: false })
    .toFile(PUB('og', `${name}.png`));
}
log(`og: ${Object.keys(pages).length} images`);

// ------------------------------------------------------------------ press kit
const people = [...facts.people.founders, ...facts.people.founding_members];
const teamFiles = {};
for (const p of people) {
  const file = p.photo.split('/').pop();
  const buf = await sharp(P('src', p.photo)).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  await fs.writeFile(PUB('press-kit/team', file), buf);
  teamFiles[file] = new Uint8Array(buf);
}
const hardware = ['assets/photos/drone-built.jpg', 'assets/photos/drone-top.jpg', 'assets/photos/scout.jpg', 'assets/photos/servo.jpg', 'assets/photos/cad.jpg', 'assets/evidence/circuit.jpg', 'assets/photos/build-bed.jpg',
  'assets/photos/bench-props.jpg', 'assets/photos/held-up.jpg', 'assets/photos/held-pixhawk.jpg', 'assets/photos/frame-on-desk.jpg', 'assets/photos/esc-arms.jpg', 'assets/photos/workbench-wide.jpg'];
const hwFiles = {};
for (const f of hardware) {
  hwFiles[path.basename(f)] = new Uint8Array(await sharp(P('src', f)).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88, mozjpeg: true }).toBuffer());
}
const logoFiles = {};
for (const f of (await fs.readdir(PUB('brand'))).sort()) logoFiles[f] = new Uint8Array(await fs.readFile(PUB('brand', f)));
// JPEG and PNG are already compressed: store them (level 0) so the ZIPs build fast
await fs.writeFile(PUB('press-kit/skylab-team-photos.zip'), zipSync(teamFiles, { level: 0 }));
await fs.writeFile(PUB('press-kit/skyrelief-hardware-photos.zip'), zipSync(hwFiles, { level: 0 }));
await fs.writeFile(PUB('press-kit/skylab-logo-files.zip'), zipSync(logoFiles, { level: 6 }));
// the original artwork lives only in the press kit, never on a page
await fs.copyFile(P('assets/brand/skylab-logo-original.png'), PUB('press-kit/original-artwork.png'));

// letter-of-support template as Word: only the letter (the guidance above "---" is on the page)
const md = await fs.readFile(P('docs/support-letter-template.md'), 'utf8');
const letter = md.split(/^---$/m)[1].trim();
const paras = [];
for (const block of letter.split(/\n\s*\n/)) {
  for (const line of block.split('\n')) {
    const box = line.match(/^- \[ \] (.*)$/);
    paras.push(new Paragraph({
      spacing: { after: box ? 80 : 200 },
      indent: box ? { left: 360 } : undefined,
      children: [new TextRun({ text: box ? `☐ ${box[1]}` : line, font: 'Arial', size: 22 })],
    }));
  }
}
paras.unshift(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 240 }, children: [new TextRun({ text: 'Letter of support (template). Replace everything in [brackets] and delete what is not true.', italics: true, font: 'Arial', size: 20, color: '555555' })] }));
const docx = await Packer.toBuffer(new Document({ creator: 'Skylab Dynamics', title: 'Letter of support: template', sections: [{ children: paras }] }));
await fs.writeFile(PUB('press-kit/support-letter-template.docx'), docx);
log(`press kit: ${people.length} portraits, 3 ZIPs, original artwork, letter template`);

// ------------------------------------------------------------------ 3D models
const glb = PUB('models/delivery.glb');
const src = [P('src/three/models.ts'), P('scripts/build-models.mjs')];
const stale = !existsSync(glb) || !existsSync(PUB('models/scout.glb')) || src.some((f) => statSync(f).mtimeMs > statSync(glb).mtimeMs);
if (stale) {
  log('models changed: rebuilding GLB and USDZ');
  const r = spawnSync(process.execPath, [P('scripts/build-models.mjs')], { stdio: 'inherit', cwd: ROOT });
  if (r.status !== 0) process.exit(r.status ?? 1);
} else {
  log('models up to date');
}
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
