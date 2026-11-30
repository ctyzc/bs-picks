// Насколько игрок хорош на каждом бойце: поправка к совету и ступень.
import { sig, type Model } from './model.ts';
import type { Battle } from './personal.ts';

export type Grade = 'good' | 'plain' | 'weak' | 'bad';
/** z — поправка без прикидки по кубкам, v — вес наблюдений, n и wins — матчи за окно WINDOW. */
export interface Skill { n: number; wins: number; exp: number; e: number; v: number; prior: number; grade: Grade; perf: Perf | null }
/** Во сколько раз больше среднего для этого бойца, за раунд. */
export interface Perf { rounds: number; dmg: number; kills: number; deaths: number }
/** K: разброс мастерства между бойцами около 0,29 логита. Это предположение, его измеряет collector/skill.ts. */
export const SKILL = { K: 12, kCls: 40, half: 30, window: 60, up: 0.15, down: 0.4, bad: 0.05, badOut: 0.1, weak: 0.2, good: 0.2, badN: 5, weakN: 3, goodN: 5 };
const DAY = 864e5;

/** Вероятности числа побед при заданных шансах: точный расчёт, без приближений. */
export function winsDist(ps: number[]): number[] {
  let d = [1];
  for (const p of ps) { const n = new Array<number>(d.length + 1).fill(0); d.forEach((x, k) => { n[k] += x * (1 - p); n[k + 1] += x * p; }); d = n; }
  return d;
}
/** Как часто столько же побед или меньше (больше) вышло бы случайно у игрока обычной силы. */
export function tails(ps: number[], wins: number): { low: number; high: number } {
  const d = winsDist(ps); let low = 0, high = 0;
  d.forEach((x, k) => { if (k <= wins) low += x; if (k >= wins) high += x; });
  return { low, high };
}
/** Ступень по матчам от старых к новым. Из «не предлагать» выйти труднее, чем войти: боец не мигает после каждой игры. */
export function gradeOf(games: { p: number; won: boolean }[]): Grade {
  let out = false, d = [1], wins = 0, n = 0, low = 1, high = 1;
  for (const g of games) {
    const x = new Array<number>(d.length + 1).fill(0); d.forEach((v, k) => { x[k] += v * (1 - g.p); x[k + 1] += v * g.p; }); d = x;
    n++; if (g.won) wins++;
    low = d.slice(0, wins + 1).reduce((a, b) => a + b, 0); high = d.slice(wins).reduce((a, b) => a + b, 0);
    out = n >= SKILL.badN && low <= (out ? SKILL.badOut : SKILL.bad);
  }
  return out ? 'bad' : n >= SKILL.weakN && low <= SKILL.weak ? 'weak' : n >= SKILL.goodN && high <= SKILL.good ? 'good' : 'plain';
}
export interface Rated { b: Battle; z: number }
/** rows: матчи с преимуществом составов в логитах. level: общий уровень игрока. */
export function skills(m: Pick<Model, 'ids' | 'patches' | 'stat'>, rows: Rated[], level: number, now: number, clsOf?: (id: number) => string | undefined): Map<number, Skill> {
  const by = new Map<number, (Rated & { p: number; k: number })[]>();
  for (const r of [...rows].sort((x, y) => x.b.t - y.b.t)) {
    const id = r.b.me, age = Math.max(0, (now - r.b.t) / DAY);
    // бой до патча, который тронул этого бойца, говорит о нынешнем бойце вдвое меньше
    const old = m.patches?.some((p) => p.brawlers?.includes(id) && Date.parse(p.date) > r.b.t && Date.parse(p.date) <= now);
    const l = by.get(id) ?? []; l.push({ ...r, p: sig(r.z + level), k: Math.pow(0.5, age / SKILL.half) * (old ? 0.5 : 1) }); by.set(id, l);
  }
  const sum = new Map([...by].map(([id, l]) => [id, { e: l.reduce((a, r) => a + r.k * ((r.b.won ? 1 : 0) - r.p), 0), v: l.reduce((a, r) => a + r.k * r.p * (1 - r.p), 0) }]));
  const cls = new Map<string, { e: number; v: number }>();
  for (const [id, s] of sum) { const c = clsOf?.(id); if (c) { const x = cls.get(c) ?? { e: 0, v: 0 }; x.e += s.e; x.v += s.v; cls.set(c, x); } }
  /** Что говорят о бойце другие бойцы того же класса. */
  const priorOf = (id: number) => { const c = clsOf?.(id), x = c ? cls.get(c) : undefined, s = sum.get(id); return x ? 0.5 * (x.e - (s?.e ?? 0)) / (x.v - (s?.v ?? 0) + SKILL.kCls) : 0; };
  const out = new Map<number, Skill>();
  for (const id of new Set([...by.keys(), ...m.ids])) {
    const l = by.get(id) ?? [], prior = priorOf(id); if (!l.length && !prior) continue;
    // ступень ставим только по свежим боям нынешней версии бойца: старые неудачи не клеймо
    const fresh = l.filter((r) => now - r.b.t <= SKILL.window * DAY && !m.patches?.some((p) => p.brawlers?.includes(id) && Date.parse(p.date) > r.b.t && Date.parse(p.date) <= now)), s = sum.get(id) ?? { e: 0, v: 0 };
    out.set(id, { n: fresh.length, wins: fresh.filter((r) => r.b.won).length, exp: fresh.reduce((a, r) => a + r.p, 0), ...s, prior, grade: gradeOf(fresh.map((r) => ({ p: r.p, won: r.b.won }))), perf: perfOf(l.map((r) => r.b), m.stat?.[id]) });
  }
  return out;
}
function perfOf(l: Battle[], avg: number[] | undefined): Perf | null {
  const t = [0, 0, 0, 0]; for (const b of l) if (b.perf && b.perf[5] > 0) { t[0] += b.perf[0]; t[1] += b.perf[1]; t[2] += b.perf[2]; t[3] += b.perf[5]; }
  if (!t[3] || !avg || !(avg[0] > 0 && avg[1] > 0 && avg[2] > 0)) return null;
  return { rounds: t[3], kills: t[0] / t[3] / avg[0], deaths: t[1] / t[3] / avg[1], dmg: t[2] / t[3] / avg[2] };
}
/** Поправка к совету. pre — прикидка по кубкам: с боями она плавно теряет вес. */
export function skillZ(s: Skill | undefined, pre = 0): number {
  const z = s ? (SKILL.K * (pre + s.prior) + s.e) / (SKILL.K + s.v) : pre;
  return Math.max(-SKILL.down, Math.min(SKILL.up, z));
}
/** Плохо заходящих убираем из советов, но только если после этого остаётся из кого выбирать. */
export function dropBad(allowed: boolean[], bad: boolean[], gone: Set<number>, min = 5): boolean[] {
  const next = allowed.map((a, i) => a && !bad[i]);
  return next.filter((a, i) => a && !gone.has(i)).length >= min ? next : allowed;
}
