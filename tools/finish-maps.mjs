// Чистка сетки: круги появления, цели режима, кольца зон. Затем признаки карты. node tools/finish-maps.mjs <grids.json> <allmaps.json>
import { readFileSync, writeFileSync } from 'node:fs';
const grids = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const list = JSON.parse(readFileSync(process.argv[3], 'utf8')).list;
const MODE = { 'Gem Grab': 'gemGrab', 'Brawl Ball': 'brawlBall', Heist: 'heist', Bounty: 'bounty', Knockout: 'knockout', 'Hot Zone': 'hotZone' };
const ZONES = { 15000292: [[10, 16]], 15000300: [[10, 16]], 15000306: [[10, 16]], 15000293: [[15, 8], [5, 24]] };
const BLOCK_F = new Set(['15000306', '15000072']);
const NAME = { 15000300: 'Ring of Fire', 15000368: "Belle's Rock", 15000548: 'Out in the Open' };
const out = {};
for (const [id, rows] of Object.entries(grids)) {
  const meta = list.find((m) => m.id === +id), mode = MODE[meta.gameMode.name];
  let g = rows.map((r) => [...r]);
  const set = (c, r, v) => { if (g[r]?.[c] !== undefined) g[r][c] = v; };
  const zones = ZONES[id] ?? [];
  // кольцо зоны: стена остаётся, только если снаружи к ней примыкает стена
  const orig = g.map((r) => [...r]);
  for (const [zx, zy] of zones) for (let r = 0; r < 33; r++) for (let c = 0; c < 21; c++) {
    const d = Math.hypot(c - zx, r - zy);
    if (d > 3.9 || d < 2.4 || orig[r][c] !== '#') continue;
    const touch = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => Math.hypot(c + dx - zx, r + dy - zy) > 3.9 && /[#f]/.test(orig[r + dy]?.[c + dx] ?? ''));
    if (!touch) g[r][c] = '.';
  }
  for (let r = 0; r < 33; r++) for (let c = 0; c < 21; c++) if (g[r][c] === 'f') g[r][c] = BLOCK_F.has(id) && !(c >= 8 && c <= 12 && (r === 0 || r === 32)) ? '#' : '.';
  const spawnRow = (r, c0, c1) => { for (let c = c0; c <= c1; c++) set(c, r, '.'); };
  if (mode === 'brawlBall') {
    // ворота: верхние и нижние ряды в центре
    for (const r of [0, 1, 2, 3, 29, 30, 31, 32]) for (let c = 7; c <= 13; c++) if (g[r][c] === '#' || g[r][c] === 'f') set(c, r, '.');
    for (let c = 7; c <= 13; c++) for (const r of [0, 1, 31, 32]) set(c, r, 'g');
    set(10, 16, '.');
    for (const r of [4, 28]) for (let c = 7; c <= 13; c++) set(c, r, c <= 8 || c >= 12 ? '#' : '.');
    for (let r = 5; r < 28; r++) if ([8, 10, 12].every((c) => g[r][c] === '#') && g[r][9] !== '#' && g[r][11] !== '#') for (const c of [8, 10, 12]) set(c, r, '.');
  } else if (id === '15000293') { spawnRow(1, 1, 5); spawnRow(31, 15, 19); }
  else { spawnRow(0, 8, 12); spawnRow(32, 8, 12); }
  if (mode === 'gemGrab') for (let r = 15; r <= 17; r++) for (let c = 9; c <= 11; c++) set(c, r, '.');
  if (mode === 'heist') { const sr = rows.findIndex((x) => /f#/.test(x.slice(8, 13))); for (const r of [3, 4, 28, 29, 27]) for (let c = 9; c <= 11; c++) if (/[f#]/.test(rows[r]?.[c] ?? '')) set(c, r, '.'); }
  if (mode === 'bounty' || mode === 'knockout') for (const r of [15, 16, 17]) set(10, r, '.');
  // симметрия: точечная или зеркальная — берём ту, что лучше сошлась, и показываем расхождения
  const pt = (r, c) => g[32 - r][20 - c], mi = (r, c) => g[32 - r][c];
  let dp = 0, dm = 0;
  for (let r = 0; r < 33; r++) for (let c = 0; c < 21; c++) { if (g[r][c] !== pt(r, c)) dp++; if (g[r][c] !== mi(r, c)) dm++; }
  // расхождения чиним по симметрии: вода > куст > стена > пол; у ворот — пол
  const other = dp <= dm ? pt : mi, rankOf = { w: 4, b: 3, '#': 2, g: 5, '.': 1 };
  const fixed = g.map((row, r) => row.map((v, c) => {
    const o = other(r, c);
    if (v === o) return v;
    if (mode === 'brawlBall' && (r <= 3 || r >= 29)) return v === 'g' || o === 'g' ? 'g' : '.';
    return rankOf[v] >= rankOf[o] ? v : o;
  }));
  g = fixed;
  // признаки
  const flat = g.flat(), n = flat.length;
  const share = (t) => flat.filter((x) => x === t).length / n;
  // длина свободной линии огня (стены мешают, вода и кусты нет): среднее по 4 направлениям
  let sum = 0, cnt = 0, cover = 0, open = 0;
  for (let r = 0; r < 33; r++) for (let c = 0; c < 21; c++) {
    if (g[r][c] === '#' || g[r][c] === 'w') continue;
    open++;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      let k = 0, x = c + dx, y = r + dy;
      while (k < 12 && g[y]?.[x] !== undefined && g[y][x] !== '#') { k++; x += dx; y += dy; }
      sum += k; cnt++;
    }
    let nb = 0;
    for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (g[y]?.[x] === '#') nb++;
    if (nb) cover++;
  }
  const mid = g.slice(11, 22).flat();
  out[id] = {
    id: +id, name: NAME[id] ?? meta.name, mode, grid: g.map((r) => r.join('')), zones: zones.length ? zones : undefined, sym: [dp, dm],
    f: { wall: +share('#').toFixed(3), bush: +share('b').toFixed(3), water: +share('w').toFixed(3), sight: +(sum / cnt).toFixed(2), cover: +(cover / open).toFixed(3),
      midBush: +(mid.filter((x) => x === 'b').length / mid.length).toFixed(3), midWall: +(mid.filter((x) => x === '#').length / mid.length).toFixed(3) },
  };
}
// относительные признаки −1..1 по всем картам сезона
const keys = Object.keys(Object.values(out)[0].f);
for (const k of keys) {
  const v = Object.values(out).map((m) => m.f[k]), mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1;
  for (const m of Object.values(out)) (m.z ??= {})[k] = +Math.max(-1, Math.min(1, (m.f[k] - mean) / sd / 1.5)).toFixed(2);
}
for (const m of Object.values(out)) console.log(m.id, m.name.padEnd(18), m.mode.padEnd(10), 'sym', m.sym.join('/').padEnd(8), JSON.stringify(m.f));
writeFileSync('knowledge/maps.json', JSON.stringify(Object.values(out).map(({ sym, ...m }) => m)));
const g2 = {}; for (const m of Object.values(out)) g2[m.id] = m.grid; writeFileSync(process.argv[2], JSON.stringify(g2));
