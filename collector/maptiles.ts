// Карта из картинки Brawlify: разбор на клетки, чистка, признаки и перерисовка пустынными клетками.
import { PNG } from 'pngjs';
import type { GameMap } from '../engine/knowledge.ts';
const COLS = 21, ROWS = 33, T = 30;
type RGB = [number, number, number];
const near = (a: RGB, b: RGB, t: number) => Math.abs(a[0] - b[0]) <= t && Math.abs(a[1] - b[1]) <= t && Math.abs(a[2] - b[2]) <= t;
const BUSH: RGB[] = [[16, 116, 28], [36, 152, 36], [54, 176, 54], [36, 96, 148], [40, 144, 180], [32, 160, 208], [20, 124, 172], [20, 180, 220], [24, 168, 200], [20, 160, 196], [20, 172, 212], [20, 136, 180], [152, 52, 136], [160, 68, 142], [168, 80, 152], [180, 56, 180], [164, 72, 148], [160, 60, 140]];
const WATER: RGB[] = [[28, 148, 220], [144, 44, 168], [0, 144, 92]];
const SPAWN: RGB[] = [[200, 72, 80], [180, 60, 72], [220, 96, 96], [28, 120, 184], [40, 136, 200], [20, 104, 168]];
const at = (p: PNG, x: number, y: number): RGB => { const k = (y * p.width + x) * 4; return [p.data[k], p.data[k + 1], p.data[k + 2]]; };
const solid = (p: PNG, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3] > 127;
export const readable = (p: PNG) => p.width === (COLS + 2) * T && p.height === (ROWS + 2) * T;

const floorsOf = (p: PNG): RGB[] => {
  const h: Record<string, number> = {};
  for (let y = 0; y < p.height; y += 3) for (let x = 0; x < p.width; x += 3) if (solid(p, x, y)) { const c = at(p, x, y).join(); h[c] = (h[c] ?? 0) + 1; }
  return Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k.split(',').map(Number) as RGB);
};
/** Темы, на которых проверены цвета кустов и воды. В незнакомой теме куст легко принять за стену, и симметрия этого не заметит. */
const THEMES: RGB[] = [[44, 40, 72], [48, 44, 76], [88, 64, 80], [96, 68, 84], [148, 80, 104], [156, 84, 112], [236, 156, 108], [248, 164, 116], [60, 148, 84], [56, 140, 80], [32, 64, 120], [36, 68, 128]];
export const knownTheme = (p: PNG) => floorsOf(p).every((f) => THEMES.some((t) => near(f, t, 6)));

/** Клетки: . пол, # стена, b куст, w вода, x вне поля, f частично занято. Спрайт выступает на 15 px вверх и 8 вниз, чистая полоса — строки 9..14. */
export function extract(p: PNG): string[][] {
  const floor = floorsOf(p);
  return Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => {
    const X = (c + 1) * T, Y = (r + 1) * T;
    if (!solid(p, X + 15, Y + 12)) return 'x';
    let fl = 0, bu = 0, wa = 0, sp = 0, n = 0;
    for (let y = 9; y < 15; y++) for (let x = 3; x < 27; x++) { const v = at(p, X + x, Y + y); n++; if (floor.some((q) => near(v, q, 6))) fl++; else if (WATER.some((q) => near(v, q, 8))) wa++; else if (BUSH.some((q) => near(v, q, 9))) bu++; else if (SPAWN.some((q) => near(v, q, 22))) sp++; }
    return wa / n > 0.6 ? 'w' : fl / n > 0.62 || (fl + sp) / n > 0.72 ? '.' : bu / n > 0.5 ? 'b' : fl / n > 0.28 ? 'f' : '#';
  }));
}
/** Чистка и симметрия. bad — сколько клеток не сошлось между половинами: по нему видно, можно ли верить разбору. */
export function clean(grid: string[][], mode: string): { grid: string[]; bad: number } {
  let g = grid.map((r) => r.map((v) => (v === 'f' ? '.' : v)));
  const set = (c: number, r: number, v: string) => { if (g[r]?.[c] !== undefined && g[r][c] !== 'x') g[r][c] = v; };
  if (mode === 'brawlBall') {
    for (let c = 7; c <= 13; c++) for (const r of [0, 1, 31, 32]) g[r][c] = 'g';
    for (let c = 9; c <= 11; c++) for (const r of [2, 3, 4, 28, 29, 30]) set(c, r, '.');
    set(10, 16, '.');
  } else for (let c = 8; c <= 12; c++) { set(c, 0, '.'); set(c, 32, '.'); }
  if (mode === 'gemGrab') for (let r = 15; r <= 17; r++) for (let c = 9; c <= 11; c++) set(c, r, '.');
  if (mode === 'heist') for (const r of [3, 4, 27, 28, 29]) for (let c = 9; c <= 11; c++) if (grid[r][c] === 'f' || grid[r][c] === '#') set(c, r, '.');
  if (mode === 'bounty' || mode === 'knockout') for (const r of [15, 16, 17]) set(10, r, '.');
  const pt = (r: number, c: number) => g[32 - r][20 - c], mi = (r: number, c: number) => g[32 - r][c];
  let dp = 0, dm = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { if (g[r][c] !== pt(r, c)) dp++; if (g[r][c] !== mi(r, c)) dm++; }
  const other = dp <= dm ? pt : mi, rank: Record<string, number> = { x: 6, g: 5, w: 4, b: 3, '#': 2, '.': 1 };
  g = g.map((row, r) => row.map((v, c) => { const o = other(r, c); return rank[v] >= rank[o] ? v : o; }));
  return { grid: g.map((r) => r.join('')), bad: Math.min(dp, dm) };
}
export function features(grid: string[]): Record<string, number> {
  const flat = grid.join('').replace(/x/g, ''), share = (t: string, s = flat) => s.split(t).length - 1, mid = grid.slice(11, 22).join('');
  let sum = 0, cnt = 0, cover = 0, open = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (/[#wx]/.test(grid[r][c])) continue;
    open++;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { let k = 0, x = c + dx, y = r + dy; while (k < 12 && grid[y]?.[x] !== undefined && grid[y][x] !== '#' && grid[y][x] !== 'x') { k++; x += dx; y += dy; } sum += k; cnt++; }
    let nb = 0; for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (grid[y]?.[x] === '#') nb++;
    if (nb) cover++;
  }
  const f3 = (v: number) => +v.toFixed(3);
  return { wall: f3(share('#') / flat.length), bush: f3(share('b') / flat.length), water: f3(share('w') / flat.length), sight: +(sum / cnt).toFixed(2), cover: f3(cover / open), midBush: f3(share('b', mid) / mid.length), midWall: f3(share('#', mid) / mid.length) };
}
/** Признаки относительно карт, по которым настроены сборки. */
export function relative(f: Record<string, number>, base: GameMap[]): Record<string, number> {
  return Object.fromEntries(Object.keys(f).map((k) => { const v = base.map((m) => m.f[k]), mean = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1; return [k, +Math.max(-1, Math.min(1, (f[k] - mean) / sd / 1.5)).toFixed(2)]; }));
}
const FLOOR: [RGB, RGB] = [[248, 164, 116], [236, 156, 108]];
type Sprite = { w: number; h: number; dy: number; px: Uint8Array };
export interface Kit { wall: Sprite; bush: Sprite; spawn: Sprite[]; mid: Record<string, Sprite>; ball: PNG | null }
function cut(p: PNG, x0: number, y0: number, w: number, h: number, dy: number): Sprite {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = at(p, x0 + x, y0 + y), k = (y * w + x) * 4, bg = !solid(p, x0 + x, y0 + y) || FLOOR.some((q) => near(v, q, 7)); px.set([...v, bg ? 0 : 255], k); }
  return { w, h, dy, px };
}
/** Клетки берём из карт набора: одиночные стена и куст, круги появления, цель режима. */
export function kitFrom(load: (id: number) => PNG, base: GameMap[]): Kit {
  const single = (ch: string) => { for (const m of base) { if (m.mode === 'brawlBall') continue; for (let r = 3; r < 30; r++) for (let c = 1; c < 20; c++) if (m.grid[r][c] === ch && m.grid[r - 1][c] === '.' && m.grid[r + 1][c] === '.' && m.grid[r + 2][c] === '.') { const p = load(m.id), X = (c + 1) * T, Y = (r + 1) * T, mid = at(p, X + 15, Y + 8); const ok = ch === 'b' ? BUSH.slice(0, 3).some((q) => near(mid, q, 14)) : mid[0] > 170 && mid[1] < 140 && mid[2] < 120 && [[2, -6], [27, -6], [2, 8], [27, 8], [15, -10]].every(([x, y]) => !FLOOR.some((q) => near(at(p, X + x, Y + y), q, 12))); if (ok) return cut(p, X, Y - 15, T, 53, -15); } } throw new Error('нет образца ' + ch); };
  const byMode = (mode: string) => base.find((m) => m.mode === mode)!, gem = load(byMode('gemGrab').id);
  const mid: Record<string, Sprite> = {};
  for (const mode of ['gemGrab', 'bounty']) { const p = load(byMode(mode).id); const w = mode === 'gemGrab' ? 3 : 1; mid[mode] = cut(p, (11.5 - w / 2) * T, (17.5 - w / 2) * T - 20, w * T, w * T + 20, 0); }
  mid.knockout = mid.bounty;
  const safe = base.find((m) => m.mode === 'heist' && /^\.+$/.test(m.grid[2].slice(8, 13) + m.grid[4].slice(8, 13) + m.grid[28].slice(8, 13)))!, sp = load(safe.id);
  mid.heist = cut(sp, 10 * T, 108, 3 * T, 78, 0); mid.heist2 = cut(sp, 10 * T, 828, 3 * T, 78, 0);
  return { wall: single('#'), bush: single('b'), spawn: [cut(gem, 8.5 * T, 0.5 * T, 6 * T, 2 * T, 0), cut(gem, 8.5 * T, 32.5 * T, 6 * T, 2 * T, 0)], mid, ball: load(byMode('brawlBall').id) };
}
export function compose(grid: string[], mode: string, kit: Kit): PNG {
  const p = new PNG({ width: (COLS + 2) * T, height: (ROWS + 2) * T });
  const px = (x: number, y: number, v: RGB | number[], a = 255) => { if (x < 0 || y < 0 || x >= p.width || y >= p.height) return; const k = (y * p.width + x) * 4; p.data[k] = v[0]; p.data[k + 1] = v[1]; p.data[k + 2] = v[2]; p.data[k + 3] = a; };
  const stamp = (s: Sprite, x0: number, y0: number) => { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const k = (y * s.w + x) * 4; if (s.px[k + 3]) px(x0 + x, y0 + s.dy + y, [s.px[k], s.px[k + 1], s.px[k + 2]]); } };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (grid[r][c] !== 'x') for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px((c + 1) * T + x, (r + 1) * T + y, FLOOR[(r + c) % 2]);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (grid[r][c] === 'w') for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const e = (grid[r - 1]?.[c] !== 'w' && y < 3) || (grid[r + 1]?.[c] !== 'w' && y > T - 4) || (grid[r][c - 1] !== 'w' && x < 3) || (grid[r][c + 1] !== 'w' && x > T - 4); px((c + 1) * T + x, (r + 1) * T + y, e ? [188, 110, 74] : [28, 148, 220]); }
  if (mode === 'brawlBall' && kit.ball) { for (const [a, b] of [[0, 5], [29, 35]]) for (let y = a * T; y < b * T; y++) for (let x = 7 * T; x < 16 * T; x++) if (solid(kit.ball, x, y)) px(x, y, at(kit.ball, x, y)); }
  else { stamp(kit.spawn[0], 8.5 * T, 0.5 * T); stamp(kit.spawn[1], 8.5 * T, 32.5 * T); }
  const mids: (() => void)[] = [];
  if (mode === 'heist') mids.push(() => { stamp(kit.mid.heist, 10 * T, 108); stamp(kit.mid.heist2, 10 * T, 828); });
  else if (kit.mid[mode]) { const s = kit.mid[mode]; mids.push(() => stamp(s, 11.5 * T - s.w / 2, 17.5 * T - (s.h - 20) / 2 - 20)); }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if ((grid[r][c] === '#' || grid[r][c] === 'b') && !(mode === 'brawlBall' && (r < 5 || r > 27) && c >= 7 && c <= 13)) stamp(grid[r][c] === '#' ? kit.wall : kit.bush, (c + 1) * T, (r + 1) * T);
  mids.forEach((f) => f());
  return p;
}
/** Разбору верим, если половины сошлись и карта похожа на настоящую. Зоны тонируют пол, их не перерисовываем. */
export const trusted = (bad: number, f: Record<string, number>, mode: string) => mode !== 'hotZone' && bad <= 10 && f.wall >= 0.02 && f.wall <= 0.3 && f.bush <= 0.45;
