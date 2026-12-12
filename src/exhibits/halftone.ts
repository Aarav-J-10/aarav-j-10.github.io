// Halftone build photos: a canvas dot screen (6px cells, --ink dots on --bg). Hovering shows the
// original photo through a 140px circle; the "Show photo" button shows the whole photo.
const CELL = 6;

export function init(fig: HTMLElement): void {
  const frame = fig.querySelector<HTMLElement>('.halftone-frame');
  const img = frame?.querySelector<HTMLImageElement>('img');
  const btn = fig.querySelector<HTMLButtonElement>('[data-halftone-toggle]');
  if (!frame || !img) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'halftone-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  frame.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); return; }

  const sample = document.createElement('canvas');
  const sctx = sample.getContext('2d', { willReadFrequently: true })!;
  let source: HTMLImageElement | null = null;

  function draw() {
    if (!source || !ctx) return;
    const w = frame!.clientWidth, h = frame!.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
    sample.width = cols; sample.height = rows;
    // object-fit: cover, centred
    const ir = source.naturalWidth / source.naturalHeight, fr = w / h;
    let sw = source.naturalWidth, sh = source.naturalHeight, sx = 0, sy = 0;
    if (ir > fr) { sw = sh * fr; sx = (source.naturalWidth - sw) / 2; } else { sh = sw / fr; sy = (source.naturalHeight - sh) / 2; }
    sctx.drawImage(source, sx, sy, sw, sh, 0, 0, cols, rows);
    const data = sctx.getImageData(0, 0, cols, rows).data;
    const cs = getComputedStyle(document.documentElement);
    const bg = cs.getPropertyValue('--bg').trim() || '#0A0F0D';
    const ink = cs.getPropertyValue('--ink').trim() || '#EAF2EE';
    const darkTheme = document.documentElement.dataset.theme !== 'light';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = ink;
    ctx.beginPath();
    const maxR = CELL * 0.62;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        // Light dots on dark show brightness; dark dots on paper show darkness.
        const v = darkTheme ? lum : 1 - lum;
        const r = maxR * Math.sqrt(v);
        if (r < 0.35) continue;
        const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2;
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  function load() {
    const src = img!.currentSrc || img!.src;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { source = im; draw(); };
    im.src = src;
  }
  if (img.complete && img.naturalWidth) load(); else img.addEventListener('load', load, { once: true });
  // lazy images: make sure it loads once the exhibit starts
  if (img.loading === 'lazy') img.loading = 'eager';

  new ResizeObserver(() => draw()).observe(frame);
  document.addEventListener('sr:theme', () => draw());

  // Hover: reveal through a 140px circle
  frame.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = frame.getBoundingClientRect();
    canvas.style.setProperty('--hx', `${e.clientX - r.left}px`);
    canvas.style.setProperty('--hy', `${e.clientY - r.top}px`);
    canvas.classList.add('has-hole');
  });
  frame.addEventListener('pointerleave', () => canvas.classList.remove('has-hole'));

  btn?.addEventListener('click', () => {
    const on = !fig.classList.contains('is-revealed');
    fig.classList.toggle('is-revealed', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Show halftone' : 'Show photo';
  });
}
