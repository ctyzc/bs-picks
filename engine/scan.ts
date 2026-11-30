// Чтение драфта с кадра экрана. Координаты в сетке шириной 1500 точек, замерены на iPad 2778×1940.
export interface Frame { width: number; height: number; data: Uint8Array | Uint8ClampedArray }
/** Где в кадре лежит игра: левый верхний угол и точек кадра на точку сетки. */
export interface Place { x: number; y: number; k: number }
export interface Img { id: number; width: number; height: number; data: Uint8Array | Uint8ClampedArray }
export type Kind = 'us' | 'them' | 'banUs' | 'banThem';
/** Участок сетки с шагом P; −1 — точка закрыта маской. */
export interface Patch { w: number; h: number; d: Float32Array }
export interface Hit { id: number; score: number }
export interface Guess { id: number; score: number; gap: number; sure: boolean; top: Hit[] }
export interface View { rows: boolean[]; foes: boolean; picked: { us: boolean[]; them: boolean[] }; banned: { us: boolean[]; them: boolean[] }; coin: boolean; badge: boolean; chat: boolean[] }
export const P = 3, W = 1500, H = 1047;
type Rect = [x: number, y: number, w: number, h: number];
interface Spec { r: Rect; c: [number, number]; sizes: number[]; tol: number; hide: (x: number, y: number) => boolean }
const BU = [[525, 160], [515, 317], [505, 476]], BT = [[122, 783], [279, 783], [436, 783]], EX = (i: number) => 57 + i * 158.5, UY = [97, 257, 417];
const seq = (a: number, b: number, s: number) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
export function spec(kind: Kind, i: number): Spec {
  if (kind === 'us') return { r: [0, UY[i] + 2, 144, 152], c: [70, UY[i] + 78], sizes: seq(146, 174, 4), tol: 30, hide: () => false };
  if (kind === 'them') { const x = EX(i); return { r: [x + 3, 643, 118, 118], c: [x + 61, 702], sizes: seq(96, 140, 4), tol: 28, hide: (X, Y) => Y > 738 || (X > x + 82 && Y > 725) || (i === 0 && Math.hypot(X - 178, Y - 641) < 28) }; }
  const [x, y] = kind === 'banUs' ? BU[i] : BT[i];
  if (kind === 'banUs') return { r: [x - 42, y - 44, 84, 88], c: [x, y], sizes: seq(54, 90, 4), tol: 12, hide: (X, Y) => Math.hypot(X - x - 23, Y - y - 22) < 24 || (i === 0 && Math.hypot(X - 571, Y - 121) < 27) };
  return { r: [x - 42, y - 44, 84, 84], c: [x, y], sizes: seq(54, 90, 4), tol: 12, hide: (X, Y) => Math.hypot(X - x - 32, Y - y - 20) < 24 };
}
const isRed = (r: number, g: number, b: number) => r > 100 && r < 205 && g < r * 0.36 && b < r * 0.36;
const isBlue = (r: number, g: number, b: number) => b > 150 && b > r + 75 && b > g + 60;
function at(f: Frame, p: Place, x: number, y: number): [number, number, number] {
  const X = Math.round(p.x + x * p.k), Y = Math.round(p.y + y * p.k);
  if (X < 0 || Y < 0 || X >= f.width || Y >= f.height) return [0, 0, 0];
  const o = (Y * f.width + X) * 4; return [f.data[o], f.data[o + 1], f.data[o + 2]];
}
/** Красная панель соперника: слева до края игры, снизу до края, сверху граница на 583. По ней находится вся игра. */
export function locate(f: Frame): Place | null {
  const red = (x: number, y: number) => { const o = (y * f.width + x) * 4; return isRed(f.data[o], f.data[o + 1], f.data[o + 2]); };
  const step = Math.max(1, f.height >> 8), need = 0.28;
  const col = (x: number) => { let n = 0, t = 0; for (let y = 0; y < f.height; y += step) { t++; if (red(x, y)) n++; } return n / t; };
  for (let x = 0; x < f.width * 0.4; x++) {
    if (col(x) < need) continue;
    const probe = Math.min(f.width - 1, x + Math.round(f.width * 0.008));
    let best = [0, 0], a = -1;
    for (let y = 0; y <= f.height; y++) { if (y < f.height && red(probe, y)) { if (a < 0) a = y; } else if (a >= 0) { if (y - a > best[1] - best[0]) best = [a, y]; a = -1; } }
    const k = (best[1] - best[0]) / (H - 583); if (k < 0.2) continue;
    const p = { x, y: best[1] - H * k, k };
    for (const q of [p, ...[-0.004, 0.004, -0.008, 0.008].map((e) => ({ x, y: best[1] - H * k * (1 + e), k: k * (1 + e) }))]) if (q.y > -0.01 * f.height && onPanel(f, q)) return q;
    return null;
  }
  return null;
}
const INSIDE = [[8, 840], [230, 840], [480, 840], [8, 1035], [300, 940], [480, 900], [195, 700], [354, 700], [20, 620], [540, 600], [500, 1000], [496, 1040]], OUTSIDE = [[565, 700], [556, 850], [550, 960], [562, 760], [522, 1000], [518, 1035]];
/** Панель соперника стоит там, где должна. */
export const onPanel = (f: Frame, p: Place) => INSIDE.filter(([x, y]) => isRed(...at(f, p, x, y))).length >= 11 && OUTSIDE.every(([x, y]) => !isRed(...at(f, p, x, y)));
function count(f: Frame, p: Place, [x, y, w, h]: Rect, ok: (r: number, g: number, b: number) => boolean) {
  let n = 0, t = 0; for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { t++; if (ok(...at(f, p, x + i, y + j))) n++; } return n / t;
}
const GREEN = (r: number, g: number, b: number) => g > 150 && r < g * 0.5 && b < g * 0.5, SIGN = (r: number, g: number, b: number) => r > 195 && g < 60 && b < 75, COIN = (r: number, g: number, b: number) => b > 110 && g > b * 0.45 && g < b * 0.85 && r < b * 0.6, YELLOW = (r: number, g: number, b: number) => r > 190 && g > 140 && b < 110;
export function view(f: Frame, p: Place): View {
  const R = [0, 1, 2];
  const rows = R.map((i) => [[370, 273], [470, 275], [300, 432], [300, 112], [470, 112], [330, 272], [470, 515], [300, 515]].filter(([, y]) => (i === 0 ? y < 200 : i === 1 ? y > 200 && y < 400 : y > 400)).some(([x, y]) => isBlue(...at(f, p, x, y))));
  return {
    rows, foes: onPanel(f, p),
    picked: { us: R.map((i) => rows[i] && count(f, p, [510 - 10 * i, 200 + 159 * i, 90, 60], GREEN) > 0.09), them: R.map((i) => count(f, p, [140 + 158 * i, 725, 60, 50], GREEN) > 0.06) },
    banned: { us: R.map((i) => rows[i] && count(f, p, [520 - 9 * i, 155 + 158 * i, 60, 60], SIGN) > 0.17), them: R.map((i) => count(f, p, [125 + 157 * i, 770, 60, 60], SIGN) > 0.17) },
    coin: rows[0] && count(f, p, [558, 108, 26, 26], COIN) > 0.4,
    badge: count(f, p, [166, 630, 24, 24], (r, g, b) => r > 190 && g > 50 && g < 130 && b > 50 && b < 130) > 0.4,
    chat: R.map((i) => rows[i] && count(f, p, [0, 97 + 160 * i, 60, 60], YELLOW) > 0.2),
  };
}
export function patch(f: Frame, p: Place, kind: Kind, i: number): Patch {
  const s = spec(kind, i), [x0, y0] = s.r, w = Math.ceil(s.r[2] / P), h = Math.ceil(s.r[3] / P), d = new Float32Array(w * h * 3).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x0 + x * P, Y = y0 + y * P; if (s.hide(X, Y)) continue;
    const ax = Math.max(0, Math.floor(p.x + X * p.k)), bx = Math.min(f.width, Math.max(ax + 1, Math.floor(p.x + (X + P) * p.k))), ay = Math.max(0, Math.floor(p.y + Y * p.k)), by = Math.min(f.height, Math.max(ay + 1, Math.floor(p.y + (Y + P) * p.k)));
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = ay; j < by; j++) for (let q = ax; q < bx; q++) { const o = (j * f.width + q) * 4; r += f.data[o]; g += f.data[o + 1]; b += f.data[o + 2]; n++; }
    if (n) { const o = (y * w + x) * 3; d[o] = r / n; d[o + 1] = g / n; d[o + 2] = b / n; }
  }
  return { w, h, d };
}
const half = (a: Patch): Patch => {
  const w = a.w >> 1, h = a.h >> 1, d = new Float32Array(w * h * 3).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = [0, 1, a.w, a.w + 1].map((e) => (2 * y * a.w + 2 * x + e) * 3); if (q.every((o) => a.d[o] >= 0)) for (let c = 0; c < 3; c++) d[(y * w + x) * 3 + c] = q.reduce((s, o) => s + a.d[o + c], 0) / 4; }
  return { w, h, d };
};
/** Эталон нужного размера: только непрозрачные точки. */
interface Ref { w: number; h: number; n: number; xy: Int16Array; c: Float32Array }
function scaled(p: Img, size: number, cell: number): Ref {
  const m = Math.max(p.width, p.height), w = Math.max(4, Math.round((size / cell) * p.width / m)), h = Math.max(4, Math.round((size / cell) * p.height / m)), xy: number[] = [], col: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = (x * p.width / w) | 0, x1 = Math.max(x0 + 1, ((x + 1) * p.width / w) | 0), y0 = (y * p.height / h) | 0, y1 = Math.max(y0 + 1, ((y + 1) * p.height / h) | 0);
    let r = 0, g = 0, b = 0, s = 0, c = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const o = (j * p.width + i) * 4, a = p.data[o + 3]; r += p.data[o] * a; g += p.data[o + 1] * a; b += p.data[o + 2] * a; s += a; c++; }
    if (s / c > 200) { xy.push(x, y); col.push(r / s, g / s, b / s); }
  }
  return { w, h, n: xy.length / 2, xy: Int16Array.from(xy), c: Float32Array.from(col) };
}
function zncc(p: Patch, R: Ref, ox: number, oy: number): number {
  let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
  for (let k = 0; k < R.n; k++) {
    const X = R.xy[2 * k] + ox, Y = R.xy[2 * k + 1] + oy; if (X < 0 || Y < 0 || X >= p.w || Y >= p.h) continue;
    const o = (Y * p.w + X) * 3; if (p.d[o] < 0) continue;
    const a0 = p.d[o], a1 = p.d[o + 1], a2 = p.d[o + 2], b0 = R.c[3 * k], b1 = R.c[3 * k + 1], b2 = R.c[3 * k + 2];
    n++; sa += a0 + a1 + a2; sb += b0 + b1 + b2; aa += a0 * a0 + a1 * a1 + a2 * a2; bb += b0 * b0 + b1 * b1 + b2 * b2; ab += a0 * b0 + a1 * b1 + a2 * b2;
  }
  if (n < R.n * 0.4) return -1;
  const N = n * 3, va = aa - sa * sa / N, vb = bb - sb * sb / N; return va > 0 && vb > 0 ? (ab - sa * sb / N) / Math.sqrt(va * vb) : -1;
}
/** Сравнение двух участков одного слота со сдвигом до двух клеток (выученный эталон). */
export function same(a: Patch, b: Patch): number {
  if (a.w !== b.w || a.h !== b.h) return -1; let best = -1;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 2; y < a.h - 2; y++) for (let x = 2; x < a.w - 2; x++) { const o = (y * a.w + x) * 3, q = ((y + dy) * a.w + x + dx) * 3; if (a.d[o] < 0 || b.d[q] < 0) continue; for (let c = 0; c < 3; c++) { const u = a.d[o + c], v = b.d[q + c]; n++; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v; } }
    const va = aa - sa * sa / n, vb = bb - sb * sb / n; if (n > a.w * a.h && va > 0 && vb > 0) best = Math.max(best, (ab - sa * sb / n) / Math.sqrt(va * vb));
  }
  return best;
}
export interface Learned { kind: Kind; id: number; p: Patch }
/** Уверенно: высокая оценка и отрыв от второго. */
export const confident = (score: number, gap: number) => (score >= 0.8 && gap >= 0.12) || (score >= 0.7 && gap >= 0.2);
export class Matcher {
  private cache = new Map<string, Ref>();
  private face: Img[]; private emoji: Img[]; learned: Learned[];
  constructor(face: Img[], emoji: Img[], learned: Learned[] = []) { this.face = face; this.emoji = emoji; this.learned = learned; }
  private ref(set: string, p: Img, size: number, cell: number) { const k = `${set}/${p.id}/${size}/${cell}`; let v = this.cache.get(k); if (!v) this.cache.set(k, (v = scaled(p, size, cell))); return v; }
  /** Готовит эталоны заранее: первый пик не должен ждать. */
  warm() { for (const kind of ['us', 'them', 'banUs', 'banThem'] as const) { const s = spec(kind, 0), ban = kind === 'banUs' || kind === 'banThem'; for (const p of ban ? this.emoji : this.face) for (const z of s.sizes) for (const c of ban ? [2 * P, P] : [4 * P, 2 * P, P]) this.ref(ban ? 'e' : 'f', p, z, c); } }
  match(a: Patch, kind: Kind, i: number): Guess {
    const s = spec(kind, i), ban = kind === 'banUs' || kind === 'banThem', set = ban ? 'e' : 'f', list = ban ? this.emoji : this.face;
    // от грубой сетки к точной: на каждом шаге остаются лучшие, место ищется только рядом с найденным
    const levels = ban ? [half(a), a] : [half(half(a)), half(a), a], cells = ban ? [2 * P, P] : [4 * P, 2 * P, P], keep = ban ? [24] : [34, 9];
    type Cand = { p: Img; s: number; z: number; cx: number; cy: number };
    let cand: Cand[] = list.map((p) => {
      const C = cells[0], best: Cand = { p, s: -2, z: 0, cx: 0, cy: 0 };
      for (let zi = 0; zi < s.sizes.length; zi += ban ? 1 : 2) {
        const z = s.sizes[zi], R = this.ref(set, p, z, C), ox = Math.round((s.c[0] - s.r[0]) / C - R.w / 2), oy = Math.round((s.c[1] - s.r[1]) / C - R.h / 2), t = Math.ceil(s.tol / C);
        for (let y = oy - t; y <= oy + t; y++) for (let x = ox - t; x <= ox + t; x++) { const v = zncc(levels[0], R, x, y); if (v > best.s) { best.s = v; best.z = z; best.cx = (x + R.w / 2) * C; best.cy = (y + R.h / 2) * C; } }
      }
      return best;
    });
    for (let l = 1; l < levels.length; l++) {
      cand.sort((x, y) => y.s - x.s);
      const C = cells[l], q = l === levels.length - 1 && !ban ? 1 : 2;
      cand = cand.slice(0, keep[l - 1]).map(({ p, z: z0, cx, cy }) => {
        const best: Cand = { p, s: -2, z: z0, cx, cy };
        for (const z of [z0 - 4, z0, z0 + 4]) {
          const R = this.ref(set, p, z, C), ox = Math.round(cx / C - R.w / 2), oy = Math.round(cy / C - R.h / 2);
          for (let y = oy - q; y <= oy + q; y++) for (let x = ox - q; x <= ox + q; x++) { const v = zncc(levels[l], R, x, y); if (v > best.s) { best.s = v; best.z = z; best.cx = (x + R.w / 2) * C; best.cy = (y + R.h / 2) * C; } }
        }
        return best;
      });
    }
    const fine: Hit[] = cand.map((c) => ({ id: c.p.id, score: c.s }));
    // выученный эталон — картинка из самой игры, поэтому засчитывается только почти полное совпадение
    for (const l of this.learned) if (l.kind === kind) { const v = same(a, l.p); if (v < 0.9) continue; const f = fine.find((h) => h.id === l.id); if (f) f.score = Math.max(f.score, v); else fine.push({ id: l.id, score: v }); }
    fine.sort((x, y) => y.score - x.score);
    const gap = fine[0].score - (fine[1]?.score ?? 0);
    return { id: fine[0].id, score: fine[0].score, gap, sure: confident(fine[0].score, gap), top: fine.slice(0, 5) };
  }
}
/** Белые буквы названия карты. Участок сетки с шагом 2. */
export const NAME: Rect = [690, 50, 270, 34];
export function nameMask(f: Frame, p: Place): Patch {
  const w = NAME[2] / 2, h = NAME[3] / 2, d = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const [r, g, b] = at(f, p, NAME[0] + 2 * x + i, NAME[1] + 2 * y + j); s += Math.min(r, g, b); } d[y * w + x] = s / 4; }
  return { w, h, d };
}
/** Похожесть двух масок названия со сдвигом. */
export function nameScore(a: Patch, b: Patch, tx = 3, ty = 3): number {
  let best = -1; const n = a.w * a.h;
  for (let dy = -ty; dy <= ty; dy++) for (let dx = -tx; dx <= tx; dx++) {
    let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const X = x + dx, Y = y + dy, u = a.d[y * a.w + x], v = X < 0 || Y < 0 || X >= b.w || Y >= b.h ? 0 : b.d[Y * b.w + X]; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v; }
    const va = aa - sa * sa / n, vb = bb - sb * sb / n; if (va > 0 && vb > 0) best = Math.max(best, (ab - sa * sb / n) / Math.sqrt(va * vb));
  }
  return best;
}
