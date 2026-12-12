// Liquid-glass lens over the hero photo: a WebGL2 fragment shader on a canvas layered over the <img>
// (which stays in the DOM for LCP and screen readers). 1.6x zoom, barrel distortion, a 1px
// specular rim and 1.5px chromatic separation at the edge. Desktop: follows the pointer (220px).
// Touch: sits still over the flight controller (160px) and can be dragged. Static state: no lens.
import { reducedMotion, slowConnection, hoverCapable } from '../scripts/util';

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;      // canvas size, device px
uniform vec2 uMouse;    // lens centre, device px from top-left
uniform float uRadius;  // device px
uniform float uZoom;
uniform float uDistort;
uniform float uDpr;
uniform vec4 uImg;      // displayed image rect: offset.xy, size.zw (device px)
out vec4 outColor;
vec3 sampleAt(vec2 p) {
  vec2 uv = clamp((p - uImg.xy) / uImg.zw, 0.0, 1.0);
  return texture(uTex, uv).rgb;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d = (p - uMouse) / uRadius;
  float r = length(d);
  if (r > 1.0) { outColor = vec4(0.0); return; }
  // Barrel distortion: magnified most at the centre, compressed toward the rim.
  vec2 s = uMouse + d * uRadius * (1.0 + uDistort * r * r) / uZoom;
  vec2 ca = (r > 0.0 ? d / r : vec2(0.0)) * 1.5 * uDpr * pow(r, 3.0);
  vec3 col = vec3(sampleAt(s + ca).r, sampleAt(s).g, sampleAt(s - ca).b);
  float px = 1.0 / uRadius;
  float rim = smoothstep(1.0 - 2.0 * uDpr * px, 1.0 - 1.0 * uDpr * px, r) * (1.0 - smoothstep(1.0 - 1.0 * uDpr * px, 1.0, r));
  col = mix(col, vec3(1.0), rim * 0.55);
  float a = 1.0 - smoothstep(1.0 - 1.0 * px, 1.0, r);
  outColor = vec4(col * a, a);
}`;

export function init(el: HTMLElement): void {
  if (reducedMotion() || slowConnection() || matchMedia('print').matches) return;
  const img = el.querySelector<HTMLImageElement>('img');
  if (!img) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'lens-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
    return sh;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = { res: U('uRes'), mouse: U('uMouse'), radius: U('uRadius'), zoom: U('uZoom'), distort: U('uDistort'), dpr: U('uDpr'), img: U('uImg') };
  gl.uniform1f(u.zoom, 1.6);
  gl.uniform1f(u.distort, 0.35);

  const touch = !hoverCapable();
  const radiusCss = touch ? 80 : 110;
  const [posX, posY] = (getComputedStyle(img).objectPosition || '50% 50%').split(/\s+/).map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
  let ready = false;
  let natW = 1, natH = 1;
  let dpr = 1;
  let lens = { x: 0, y: 0, visible: touch };
  let imgRect = { x: 0, y: 0, w: 1, h: 1 }; // css px

  function layout() {
    const w = el.clientWidth, h = el.clientHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.max(w / natW, h / natH);
    const dw = natW * scale, dh = natH * scale;
    imgRect = { x: (w - dw) * posX, y: (h - dh) * posY, w: dw, h: dh };
  }
  /** The flight controller sits at the photo's focal point (58% 45%). */
  function parkOnController() {
    lens.x = imgRect.x + imgRect.w * posX;
    lens.y = imgRect.y + imgRect.h * posY;
  }
  let raf = 0;
  function draw() {
    raf = 0;
    if (!ready) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!lens.visible) return;
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform2f(u.mouse, lens.x * dpr, lens.y * dpr);
    gl.uniform1f(u.radius, radiusCss * dpr);
    gl.uniform1f(u.dpr, dpr);
    gl.uniform4f(u.img, imgRect.x * dpr, imgRect.y * dpr, imgRect.w * dpr, imgRect.h * dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (handle) { handle.style.transform = `translate(${lens.x}px, ${lens.y}px)`; }
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };

  let handle: HTMLElement | null = null;
  function start(source: HTMLImageElement) {
    natW = source.naturalWidth; natH = source.naturalHeight;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    el.append(canvas);
    layout();
    parkOnController();
    ready = true;
    schedule();
    new ResizeObserver(() => { layout(); if (touch) parkOnController(); schedule(); }).observe(el);

    const hero = el.closest('.hero') as HTMLElement | null;
    if (!touch && hero) {
      hero.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = el.getBoundingClientRect();
        lens = { x: e.clientX - r.left, y: e.clientY - r.top, visible: true };
        schedule();
      });
      hero.addEventListener('pointerleave', () => { lens.visible = false; schedule(); });
      lens.visible = false;
    } else {
      // Touch: a drag handle the size of the lens; the rest of the photo still scrolls the page.
      handle = document.createElement('div');
      handle.className = 'lens-handle';
      handle.setAttribute('aria-hidden', 'true');
      handle.style.inlineSize = handle.style.blockSize = `${radiusCss * 2}px`;
      el.append(handle);
      let drag: { id: number; dx: number; dy: number } | null = null;
      handle.addEventListener('pointerdown', (e) => {
        const r = el.getBoundingClientRect();
        drag = { id: e.pointerId, dx: e.clientX - r.left - lens.x, dy: e.clientY - r.top - lens.y };
        handle!.setPointerCapture(e.pointerId);
      });
      handle.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const r = el.getBoundingClientRect();
        lens.x = Math.max(0, Math.min(r.width, e.clientX - r.left - drag.dx));
        lens.y = Math.max(0, Math.min(r.height, e.clientY - r.top - drag.dy));
        schedule();
      });
      const end = () => { drag = null; };
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    }
  }
  canvas.addEventListener('webglcontextlost', () => { canvas.remove(); handle?.remove(); });

  const go = () => {
    const src = img.currentSrc || img.src;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => start(im);
    im.src = src;
  };
  if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
}
