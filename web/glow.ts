// Свечение фона: три мягких пятна плывут за указателем и прокруткой с разной инерцией.
// Рисует видеокарта: яркость считается в дробных числах, а перед округлением до 8 бит добавляется шум
// в один уровень (дизеринг), поэтому на тёмном фоне не видно колец. Без WebGL остаются CSS-градиенты.
// Когда всё остановилось, цикл засыпает и ничего не перерисовывает.

/** Центр от середины экрана и размер (доли большей стороны), цвет прибавки 0..255. */
const SPOTS = [
  { x: 0, y: 0, r: 0.27, c: [34, 36, 43] },
  { x: 0.48, y: -0.22, r: 0.20, c: [34, 36, 40] },
  { x: -0.35, y: 0.37, r: 0.18, c: [31, 34, 42] },
];
/** Сдвиг по x и по y (доли экрана), скорость догоняния. */
const DEPTH = [[0.30, 0.24, 0.045], [-0.22, -0.18, 0.028], [0.14, -0.26, 0.018]];
const FRAG = `precision highp float;
uniform vec2 res; uniform vec3 spot[3]; uniform vec3 tint[3];
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec3 c = vec3(9., 10., 13.);
  for (int i = 0; i < 3; i++) { vec2 d = (p - spot[i].xy) / spot[i].z; c += tint[i] * exp(-dot(d, d)); }
  vec3 n = vec3(hash(gl_FragCoord.xy), hash(gl_FragCoord.xy + 71.7), hash(gl_FragCoord.xy + 153.1)) + vec3(hash(gl_FragCoord.xy + 37.3), hash(gl_FragCoord.xy + 211.9), hash(gl_FragCoord.xy + 97.5)) - 1.;
  gl_FragColor = vec4((c + n) / 255., 1.);
}`;
type Draw = (pos: { x: number; y: number }[]) => void;

function gpu(root: HTMLElement, lost: () => void): Draw | null {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const res = gl.getUniformLocation(pr, 'res'), spot = gl.getUniformLocation(pr, 'spot'), tint = gl.getUniformLocation(pr, 'tint');
  gl.uniform3fv(tint, SPOTS.flatMap((s) => s.c));
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cv.remove(); lost(); });
  root.append(cv);
  return (pos) => {
    // один пиксель холста на один CSS-пиксель: мягкому фону больше не нужно, а телефону в 9 раз легче
    const W = innerWidth, H = innerHeight, m = Math.max(W, H);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); }
    gl.uniform2f(res, W, H);
    gl.uniform3fv(spot, SPOTS.flatMap((s, i) => [W / 2 + s.x * m + pos[i].x, H / 2 + s.y * m + pos[i].y, s.r * m]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
function css(root: HTMLElement): Draw {
  const el = SPOTS.map(() => root.appendChild(document.createElement('i')));
  return (pos) => pos.forEach((p, i) => { el[i].style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`; });
}
export function startGlow() {
  const root = document.createElement('div'); root.className = 'glow'; root.setAttribute('aria-hidden', 'true');
  document.body.prepend(root);
  const pos = SPOTS.map(() => ({ x: 0, y: 0 }));
  let draw: Draw = gpu(root, () => { draw = css(root); draw(pos); }) ?? css(root);
  draw(pos);
  addEventListener('resize', () => draw(pos));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let mx = 0, my = 0, scroll = 0, last = scrollY, raf = 0;
  const frame = () => {
    let moving = Math.abs(scroll) > 0.002;
    scroll *= 0.955;
    DEPTH.forEach(([dx, dy, k], i) => {
      const tx = mx * dx * innerWidth, ty = (my * dy + scroll * (i === 1 ? -0.5 : 0.75)) * innerHeight, p = pos[i];
      p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
      if (Math.abs(tx - p.x) + Math.abs(ty - p.y) > 0.4) moving = true;
    });
    draw(pos);
    raf = moving && !document.hidden ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { raf ||= requestAnimationFrame(frame); };
  window.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; wake(); }, { passive: true });
  const push = (d: number) => { scroll = Math.max(-0.6, Math.min(0.6, scroll + d / innerHeight * 0.35)); wake(); };
  // прокрутка страницы, а также колесо там, где прокручивать нечего
  addEventListener('scroll', () => { push(scrollY - last); last = scrollY; }, { passive: true });
  window.addEventListener('wheel', (e) => { if (document.documentElement.scrollHeight <= innerHeight + 2) push(e.deltaY * 0.6); }, { passive: true });
  addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
}
