// Измеряет на логах, сколько в победах мастерства на бойце и предсказывает ли качество игры будущие победы.
// Хранятся только суммы по парам матчей одного игрока: ни тегов, ни отдельных матчей здесь нет.
import { sig, value, viewFor, type MapView, type Model } from '../engine/model.ts';
import type { DraftSet } from './sets.ts';
/** Строки: тот же боец / другой, исход первого матча 0/1. Столбцы: пар, Σy2, Σy2², Σ(y1·y2), затем для убийств, смертей и урона: пар, Σx, Σx², Σ(x·y2). */
export type Sums = Record<'s0' | 's1' | 'd0' | 'd1', number[]>;
export const empty = (): Sums => ({ s0: Array(8 + 8).fill(0), s1: Array(16).fill(0), d0: Array(16).fill(0), d1: Array(16).fill(0) });
export const cleanSums = (x: unknown): Sums => { const e = empty(), o = x as Partial<Sums> | null; for (const k of Object.keys(e) as (keyof Sums)[]) if (Array.isArray(o?.[k]) && o[k]!.length === 16 && o[k]!.every(Number.isFinite)) e[k] = o[k]!; return e; };
const ratio = (a: number, b: number) => Math.max(-1, Math.min(1, Math.log((a + 0.5 * b) / (1.5 * b))));
export function meter(m: Model) {
  const views = new Map<number, MapView>(), at = new Map(m.maps.map((x, i) => [x.id, i]));
  /** since: пары, где оба матча уже видели при прошлом визите, второй раз не считаем. */
  return (sets: DraftSet[], tag: string, acc: Sums, since = 0) => {
    const g = sets.flatMap((s) => {
      const i = s.tags.indexOf(tag), mi = at.get(s.mapId), A = s.players.slice(0, 3).map((p) => m.ix.get(p.id)), B = s.players.slice(3).map((p) => m.ix.get(p.id));
      if (i < 0 || mi === undefined || [...A, ...B].includes(undefined)) return [];
      let v = views.get(mi); if (!v) views.set(mi, (v = viewFor(m, mi)));
      const won = s.winsA > s.winsB === i < 3, z = value(v, A as number[], B as number[]) * (i < 3 ? 1 : -1), p = s.players[i], avg = m.stat?.[p.id];
      const x = p.rounds && avg && avg[0] > 0 && avg[1] > 0 && avg[2] > 0 ? [ratio(p.kills / p.rounds, avg[0]), ratio(p.deaths / p.rounds, avg[1]), ratio(p.dmg / p.rounds, avg[2])] : null;
      return [{ t: s.time, id: p.id, won, y: (won ? 1 : 0) - sig(z), x }];
    }).sort((a, b) => a.t - b.t);
    for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) {
      if (g[b].t <= since) continue;
      const c = acc[`${g[a].id === g[b].id ? 's' : 'd'}${g[a].won ? 1 : 0}` as keyof Sums], y = g[b].y;
      c[0]++; c[1] += y; c[2] += y * y; c[3] += g[a].y * y;
      g[a].x?.forEach((x, j) => { const o = 4 + j * 4; c[o]++; c[o + 1] += x; c[o + 2] += x * x; c[o + 3] += x * y; });
    }
  };
}
/** Выводы из сумм. sd — разброс мастерства на бойце в логитах, K — соответствующий вес; slope — насколько прирост показателя меняет следующую победу на том же бойце сверх другого. */
export function report(a: Sums) {
  const cov = (k: 's' | 'd') => { const n = a[`${k}0`][0] + a[`${k}1`][0]; return n ? (a[`${k}0`][3] + a[`${k}1`][3]) / n : 0; };
  const pairs = a.s0[0] + a.s1[0], v = (cov('s') - cov('d')) / 0.0576, sd = Math.sqrt(Math.max(0, v));
  const slope = (j: number) => ['0', '1'].map((w) => { const [s, d] = ['s', 'd'].map((k) => { const c = a[(k + w) as keyof Sums], o = 4 + j * 4, n = c[o]; if (n < 100) return 0; const my = c[1] / (c[0] || 1), vx = c[o + 2] / n - (c[o + 1] / n) ** 2; return vx > 1e-6 ? (c[o + 3] / n - (c[o + 1] / n) * my) / vx : 0; }); return +(s - d).toFixed(4); });
  return { pairs, se: pairs ? +(0.25 / Math.sqrt(pairs) / 0.0576).toFixed(4) : null, varSkill: +v.toFixed(4), sd: +sd.toFixed(3), K: v > 0 ? +(1 / v).toFixed(1) : null, kills: slope(0), deaths: slope(1), dmg: slope(2) };
}
