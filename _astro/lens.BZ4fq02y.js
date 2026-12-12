import{r as F,s as X,h as B}from"./Base.astro_astro_type_script_index_0_lang.DpCinsjD.js";const N=`#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`,G=`#version 300 es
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
}`;function W(u){if(F()||X()||matchMedia("print").matches)return;const p=u.querySelector("img");if(!p)return;const n=document.createElement("canvas");n.className="lens-canvas",n.setAttribute("aria-hidden","true");const e=n.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1});if(!e)return;const _=(t,a)=>{const s=e.createShader(t);if(e.shaderSource(s,a),e.compileShader(s),!e.getShaderParameter(s,e.COMPILE_STATUS))throw new Error(e.getShaderInfoLog(s)??"shader");return s},f=e.createProgram();if(e.attachShader(f,_(e.VERTEX_SHADER,N)),e.attachShader(f,_(e.FRAGMENT_SHADER,G)),e.linkProgram(f),!e.getProgramParameter(f,e.LINK_STATUS))return;e.useProgram(f);const C=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,C),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);const y=e.getAttribLocation(f,"aPos");e.enableVertexAttribArray(y),e.vertexAttribPointer(y,2,e.FLOAT,!1,0,0);const h=t=>e.getUniformLocation(f,t),v={res:h("uRes"),mouse:h("uMouse"),radius:h("uRadius"),zoom:h("uZoom"),distort:h("uDistort"),dpr:h("uDpr"),img:h("uImg")};e.uniform1f(v.zoom,1.6),e.uniform1f(v.distort,.35);const x=!B(),P=x?80:110,[w,L]=(getComputedStyle(p).objectPosition||"50% 50%").split(/\s+/).map(t=>t.endsWith("%")?parseFloat(t)/100:.5);let b=!1,R=1,T=1,c=1,r={x:0,y:0,visible:x},l={x:0,y:0,w:1,h:1};function D(){const t=u.clientWidth,a=u.clientHeight;c=Math.min(2,devicePixelRatio||1),n.width=Math.round(t*c),n.height=Math.round(a*c);const s=Math.max(t/R,a/T),i=R*s,d=T*s;l={x:(t-i)*w,y:(a-d)*L,w:i,h:d}}function I(){r.x=l.x+l.w*w,r.y=l.y+l.h*L}let A=0;function M(){A=0,b&&(e.viewport(0,0,n.width,n.height),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),r.visible&&(e.uniform2f(v.res,n.width,n.height),e.uniform2f(v.mouse,r.x*c,r.y*c),e.uniform1f(v.radius,P*c),e.uniform1f(v.dpr,c),e.uniform4f(v.img,l.x*c,l.y*c,l.w*c,l.h*c),e.drawArrays(e.TRIANGLE_STRIP,0,4),o&&(o.style.transform=`translate(${r.x}px, ${r.y}px)`)))}const g=()=>{A||(A=requestAnimationFrame(M))};let o=null;function U(t){R=t.naturalWidth,T=t.naturalHeight;const a=e.createTexture();e.bindTexture(e.TEXTURE_2D,a),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,t),u.append(n),D(),I(),b=!0,g(),new ResizeObserver(()=>{D(),x&&I(),g()}).observe(u);const s=u.closest(".hero");if(!x&&s)s.addEventListener("pointermove",i=>{if(i.pointerType!=="mouse")return;const d=u.getBoundingClientRect();r={x:i.clientX-d.left,y:i.clientY-d.top,visible:!0},g()}),s.addEventListener("pointerleave",()=>{r.visible=!1,g()}),r.visible=!1;else{o=document.createElement("div"),o.className="lens-handle",o.setAttribute("aria-hidden","true"),o.style.inlineSize=o.style.blockSize=`${P*2}px`,u.append(o);let i=null;o.addEventListener("pointerdown",m=>{const E=u.getBoundingClientRect();i={id:m.pointerId,dx:m.clientX-E.left-r.x,dy:m.clientY-E.top-r.y},o.setPointerCapture(m.pointerId)}),o.addEventListener("pointermove",m=>{if(!i||m.pointerId!==i.id)return;const E=u.getBoundingClientRect();r.x=Math.max(0,Math.min(E.width,m.clientX-E.left-i.dx)),r.y=Math.max(0,Math.min(E.height,m.clientY-E.top-i.dy)),g()});const d=()=>{i=null};o.addEventListener("pointerup",d),o.addEventListener("pointercancel",d)}}n.addEventListener("webglcontextlost",()=>{n.remove(),o?.remove()});const S=()=>{const t=p.currentSrc||p.src,a=new Image;a.decoding="async",a.onload=()=>U(a),a.src=t};p.complete&&p.naturalWidth?S():p.addEventListener("load",S,{once:!0})}export{W as init};
