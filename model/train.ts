import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readRows, type MapInfo } from '../collector/store.ts';
import type { Patch } from '../collector/patches.ts';
import { trends } from './trend.ts';
import { addFamiliarity, familiarity, fit, fitFamiliarity, rescale, score, temperature, PRIORS, type Sample, type Priors } from './fit.ts';

const DIR = process.env.DATA_DIR ?? '.data';
const maps: MapInfo[] = JSON.parse(readFileSync(`${DIR}/maps.json`, 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const auto: Patch[] = existsSync(`${DIR}/patches.json`) ? JSON.parse(readFileSync(`${DIR}/patches.json`, 'utf8')) : [];
const patches: Patch[] = [...(JSON.parse(readFileSync(new URL('../knowledge/patches.json', import.meta.url), 'utf8')) as Patch[]), ...auto].filter((p) => p.date <= today).sort((a, b) => a.date.localeCompare(b.date));
const lastPatch = patches.at(-1)!.date;
const rows = [...readRows(DIR)];
const now = Date.now();
const ids = [...new Set(rows.flatMap((r) => [...r.a, ...r.b]))].sort((x, y) => x - y);
const ix = new Map(ids.map((id, i) => [id, i]));
const modes = [...new Set(maps.map((m) => m.mode))].sort();
const n = ids.length, d = { n, modes: modes.length, maps: maps.length };

const samples: (Sample & { h: number })[] = [];
const byMode = modes.map(() => 0), byMap = maps.map(() => 0), byRank: Record<string, number> = {};
let k = 0;
for (const r of rows) {
  if (r.winsA === r.winsB) continue;
  const age = (now - Date.parse(r.day)) / 864e5;
  const w = Math.pow(0.5, age / 10) * (r.day < lastPatch ? 0.15 : 1) * (r.rank >= 13 ? 1 : 0.6);
  // каждая десятая запись — контрольная; порядок записей не связан с исходом
  samples.push({ map: r.map, mode: modes.indexOf(maps[r.map].mode), a: r.a.map((i) => ix.get(i)!), b: r.b.map((i) => ix.get(i)!), y: r.winsA > r.winsB ? 1 : 0, w, h: k++ % 10 });
  byMode[modes.indexOf(maps[r.map].mode)]++; byMap[r.map]++;
  const rk = r.rank >= 19 ? 'masters' : r.rank >= 16 ? 'legendary' : r.rank >= 13 ? 'mythic' : 'diamond';
  byRank[rk] = (byRank[rk] ?? 0) + 1;
}
if (samples.length < 1000) { console.log('Мало данных для обучения:', samples.length); process.exit(0); }
// 80% учим, на 10% выбираем настройку, на последних 10% честно меряем один раз
const tr = samples.filter((s) => s.h > 1), va = samples.filter((s) => s.h === 1), te = samples.filter((s) => s.h === 0);

// Базовый вариант: только сила бойцов на карте, без пар.
const fBase = fit(tr, d, PRIORS, { pairs: false }), baseVa = score(fBase, va, false), base = score(fBase, te, false);
// связки и матчапы подбираются отдельно; 0 — без пар
const scale = (c: number, m: number): Priors => ({ ...PRIORS, sG: PRIORS.sG * c, sM: PRIORS.sM * c, mG: PRIORS.mG * m, mM: PRIORS.mM * m });
let best = { c: 0, m: 0, ll: baseVa.logloss, f: fBase };
for (const c of [0.5, 1, 1.5]) for (const m of [0.5, 1, 1.5, 2]) {
  const f = fit(tr, d, scale(c, m)), v = score(f, va);
  console.log('связки ×' + c, 'матчапы ×' + m, 'выбор:', v.logloss.toFixed(5));
  if (v.logloss < best.ll) best = { c, m, ll: v.logloss, f };
}
const famTr = familiarity(tr, d), FB = fitFamiliarity(best.f, famTr, va, best.c > 0);
const tuned = addFamiliarity(best.f, famTr, FB.b);
console.log('редкость пика: вес', FB.b, 'выбор', FB.before.toFixed(5), '->', FB.after.toFixed(5), '| контроль', score(best.f, te, best.c > 0).logloss.toFixed(5), '->', score(tuned, te, best.c > 0).logloss.toFixed(5));
const T = temperature(tuned, va, best.c > 0), final = score(rescale(tuned, T), te, best.c > 0);
console.log('множитель уверенности', T, JSON.stringify(final.calib));
console.log('только сила, выбор:', baseVa.logloss.toFixed(5), '| контроль', te.length, 'сила:', base.logloss.toFixed(5), base.acc.toFixed(4), `модель связки ×${best.c} матчапы ×${best.m}`, final.logloss.toFixed(5), final.acc.toFixed(4));
const f = rescale(addFamiliarity(fit(samples, d, best.c ? scale(best.c, best.m) : PRIORS, { pairs: best.c > 0 }), familiarity(samples, d), FB.b), T);

// Счётчики: карта×боец, пары, баны.
const N = n * n, mp = maps.length;
const pick = new Uint32Array(mp * n), win = new Float64Array(mp * n), ban = new Uint32Array(mp * n);
const vs = new Uint32Array(modes.length * N), wi = new Uint32Array(modes.length * N);
for (const r of rows) {
  const M = modes.indexOf(maps[r.map].mode) * N, A = r.a.map((i) => ix.get(i)!), B = r.b.map((i) => ix.get(i)!);
  for (const i of A) { pick[r.map * n + i]++; if (r.winsA > r.winsB) win[r.map * n + i]++; }
  for (const i of B) { pick[r.map * n + i]++; if (r.winsB > r.winsA) win[r.map * n + i]++; }
  for (const i of A) for (const j of B) { vs[M + i * n + j]++; vs[M + j * n + i]++; }
  for (const t of [A, B]) for (const i of t) for (const j of t) if (i !== j) wi[M + i * n + j]++;
  for (const b of r.bans) { const q = ix.get(b); if (q !== undefined) ban[r.map * n + q]++; }
}
const stat: Record<string, number[]> = {};
for (const file of existsSync(`${DIR}/stats`) ? readdirSync(`${DIR}/stats`) : [])
  for (const [key, v] of Object.entries(JSON.parse(gunzipSync(readFileSync(`${DIR}/stats/${file}`)).toString()) as Record<string, number[]>)) {
    const id = key.split(':')[1]; const c = (stat[id] ??= [0, 0, 0, 0, 0, 0]); v.forEach((x, i) => (c[i] += x));
  }

const trend = trends((function* () { for (const r of rows) if (r.winsA !== r.winsB) yield { day: r.day, map: r.map, a: r.a.map((i) => ix.get(i)!), b: r.b.map((i) => ix.get(i)!), aWon: r.winsA > r.winsB }; })(), n, maps.length, now);
console.log('стрелок: общих', trend.all.filter(Boolean).length, 'по картам', trend.map.flat().filter(Boolean).length);
// бои за последние 4 дня: по ним видно, какие карты сейчас в сезоне
const recent = maps.map((_, m) => rows.reduce((c, r) => c + (r.map === m && now - Date.parse(r.day) < 4 * 864e5 ? 1 : 0), 0));

const Q = 250; // шаг квантования логита
const b64 = (a: ArrayBufferView) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const i8 = (a: Float32Array) => b64(Int8Array.from(a, (v) => Math.max(-127, Math.min(127, Math.round(v * Q)))));
const u16 = (a: Uint32Array) => b64(Uint16Array.from(a, (v) => Math.min(65535, v)));
const trial: Record<string, [number, number]> = existsSync(`${DIR}/trial.json`) ? JSON.parse(readFileSync(`${DIR}/trial.json`, 'utf8')) : {};
const catalog = existsSync(`${DIR}/catalog.json`) ? JSON.parse(readFileSync(`${DIR}/catalog.json`, 'utf8')) : null;
const days = [...new Set(rows.map((r) => r.day))].sort();
writeFileSync(`${DIR}/model.json`, JSON.stringify({
  v: 1, built: new Date(now).toISOString(), patch: patches.find((p) => p.date === lastPatch), q: Q, ids, modes,
  maps: maps.map((m, i) => ({ ...m, n: byMap[i], recent: recent[i] })), trend, patches,
  str: Array.from({ length: mp }, (_, m) => Array.from({ length: n }, (_, i) => +(f.g[i] + f.m[modes.indexOf(maps[m].mode) * n + i] + f.p[m * n + i]).toFixed(3))),
  pick: Array.from({ length: mp }, (_, m) => [...pick.subarray(m * n, (m + 1) * n)]),
  win: Array.from({ length: mp }, (_, m) => [...win.subarray(m * n, (m + 1) * n)]),
  ban: Array.from({ length: mp }, (_, m) => [...ban.subarray(m * n, (m + 1) * n)]),
  synG: i8(f.sG), synM: i8(f.sM), matG: i8(f.mG), matM: i8(f.mM), nVs: u16(vs), nWith: u16(wi),
  stat: Object.fromEntries(Object.entries(stat).map(([id, c]) => [id, c.slice(1).map((x) => +(x / Math.max(1, c[0])).toFixed(2))])),
  trial: Object.entries(trial).filter(([, [c, b]]) => c >= 8 && b / c >= 0.08 && b >= 2).sort((x, y) => y[1][1] - x[1][1]).slice(0, 8).map(([id]) => +id),
  buffies: existsSync(`${DIR}/buffies.json`) ? JSON.parse(readFileSync(`${DIR}/buffies.json`, 'utf8')) : {},
  extra: existsSync(`${DIR}/extra/extra.json`) ? JSON.parse(readFileSync(`${DIR}/extra/extra.json`, 'utf8')) : undefined,
  catalog,
  info: { sets: samples.length, from: days[0], to: days.at(-1), byRank, byMode: Object.fromEntries(modes.map((m, i) => [m, byMode[i]])),
    test: { n: te.length, base: { logloss: base.logloss, acc: base.acc }, model: { logloss: final.logloss, acc: final.acc, pairs: best.m, syn: best.c }, calib: final.calib } },
}));
console.log('модель готова:', samples.length, 'драфтов,', n, 'бойцов,', mp, 'карт');
