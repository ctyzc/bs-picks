// Спрайт выступает за клетку на 15 px вверх и 8 px вниз, поэтому смотрим только строки 9..14 клетки.
// Разбор картинок карт BrawlAPI в сетку клеток. Картинки: <dir>/<id>.png (690×1050, клетка 30, рамка 1 клетка).
// Клетки: . пол, # стена, b куст, w вода, x вне поля, f забор (сквозь него стреляют). Запуск: node tools/extract-maps.mjs <dir> [только id]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import pkg from 'pngjs';
const { PNG } = pkg;
const dir = process.argv[2];
const near = (a, b, t) => Math.abs(a[0] - b[0]) <= t && Math.abs(a[1] - b[1]) <= t && Math.abs(a[2] - b[2]) <= t;
const BUSH = [[16,116,28],[36,152,36],[54,176,54],[36,96,148],[40,144,180],[32,160,208],[20,124,172],[20,180,220],[24,168,200],[20,160,196],[20,172,212],[20,136,180],[152,52,136],[160,68,142],[168,80,152],[180,56,180],[164,72,148],[160,60,140]];
const WATER = [[28,148,220],[144,44,168],[0,144,92]];
const ZONE = [[24,92,156],[20,104,176],[40,116,188],[108,144,168],[116,148,172],[132,160,184],[28,100,166],[32,108,180]];
const SPAWN = [[200,72,80],[180,60,72],[220,96,96],[28,120,184],[40,136,200],[20,104,168]];
// Горячие зоны: центр (клетки) и радиус. Внутри цвета тонированы, поэтому пол узнаём по ровности заливки.
const ZONES = { 15000292: [[10, 16]], 15000300: [[10, 16]], 15000306: [[10, 16]], 15000293: [[15, 8], [5, 24]] };
const out = {};
for (const f of readdirSync(dir).filter((x) => x.endsWith('.png')).sort()) {
  const id = f.slice(0, -4);
  const p = PNG.sync.read(readFileSync(`${dir}/${f}`));
  const solid = (x, y) => p.data[(y * p.width + x) * 4 + 3] > 127;
  const at = (x, y) => { const k = (y * p.width + x) * 4; return [p.data[k], p.data[k + 1], p.data[k + 2]]; };
  const h = {};
  for (let y = 0; y < p.height; y += 3) for (let x = 0; x < p.width; x += 3) { const c = at(x, y).join(); if (solid(x, y)) h[c] = (h[c] ?? 0) + 1; }
  const floor = Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k.split(',').map(Number));
  const grid = [];
  for (let r = 1; r <= 33; r++) {
    let row = '';
    for (let c = 1; c <= 21; c++) {
      if (!solid(c * 30 + 15, r * 30 + 12)) { row += 'x'; continue; }
      let fl = 0, bu = 0, wa = 0, zo = 0, n = 0, edge = 0;
      const px = [];
      for (let y = 9; y < 15; y++) for (let x = 3; x < 27; x++) {
        const v = at(c * 30 + x, r * 30 + y);
        n++; px.push((v[0] + v[1] + v[2]) / 3);
        if (floor.some((q) => near(v, q, 6))) fl++;
        else if (WATER.some((q) => near(v, q, 8))) wa++;
        else if (BUSH.some((q) => near(v, q, 9))) bu++;
        else if (ZONE.some((q) => near(v, q, 12)) || SPAWN.some((q) => near(v, q, 22))) zo++;
        else edge++;
      }
      const mean = px.reduce((q, w) => q + w, 0) / n, sd = Math.sqrt(px.reduce((q, w) => q + (w - mean) ** 2, 0) / n);
      const inZone = (ZONES[id] ?? []).some(([zx, zy]) => Math.hypot(c - 1 - zx, r - 1 - zy) <= 3.9);
      if (inZone) { row += sd < 17 ? '.' : '#'; continue; }
      row += wa / n > 0.6 ? 'w' : fl / n > 0.62 || (fl + zo) / n > 0.72 ? '.' : bu / n > 0.5 ? 'b' : fl / n > 0.28 ? 'f' : '#';
    }
    grid.push(row);
  }
  out[id] = grid;
}
writeFileSync(process.argv[3] ?? '/dev/stdout', JSON.stringify(out, null, 0));
