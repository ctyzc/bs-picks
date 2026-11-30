// «Мой боец против героя»: что в исходах осталось сверх составов, уровня игрока и мастерства на бойце.
import { sig, type Model } from './model.ts';
import type { Rated } from './skill.ts';
/** K — осторожность каждой ступени: столько «ничейных» наблюдений лежит до первого боя. cap — предел одной пары в пиках, ban — в банах. */
export const DUEL = { foe: 40, cls: 60, pair: 40, ally: 60, half: 45, cap: 0.07, capAlly: 0.04, ban: 0.2, show: 3 };
export interface Count { n: number; wins: number }
export interface Duels { foe: Map<number, number>; cls: Map<string, number>; pair: Map<string, number>; ally: Map<string, number>; seen: Map<string, Count>; use: Map<number, number> }
export const noDuels = (): Duels => ({ foe: new Map(), cls: new Map(), pair: new Map(), ally: new Map(), seen: new Map(), use: new Map() });
const DAY = 864e5, clamp = (x: number, c: number) => Math.max(-c, Math.min(c, x));
/** Совместная оценка с усадкой: поправки всех ступеней подбираются вместе, поэтому вина за матч делится между ними, а не повторяется. */
export function duels(m: Pick<Model, 'patches'>, rows: Rated[], level: number, skill: (id: number) => number, now: number, clsOf?: (id: number) => string | undefined): Duels {
  const out = noDuels(), val: number[] = [], K: number[] = [], ix = new Map<string, number>(), idx = (k: string, p: number) => { let i = ix.get(k); if (i === undefined) { ix.set(k, (i = val.length)); val.push(0); K.push(p); } return i; };
  const games = [...rows].sort((a, b) => a.b.t - b.b.t).map(({ b, z }) => {
    const p = sig(z + level + skill(b.me)), patched = (id: number, t: number) => m.patches?.some((x) => x.brawlers?.includes(id) && Date.parse(x.date) > t && Date.parse(x.date) <= now);
    const k = Math.pow(0.5, Math.max(0, now - b.t) / DAY / DUEL.half) * (patched(b.me, b.t) ? 0.5 : 1);
    out.use.set(b.me, (out.use.get(b.me) ?? 0) + k);
    const ps: number[] = [];
    for (const f of new Set(b.foes)) {
      const key = `${b.me}:${f}`, c = out.seen.get(key) ?? { n: 0, wins: 0 }; c.n++; if (b.won) c.wins++; out.seen.set(key, c);
      ps.push(idx('f' + f, DUEL.foe), idx('p' + key, DUEL.pair)); const cl = clsOf?.(f); if (cl) ps.push(idx(`c${b.me}:${cl}`, DUEL.cls));
    }
    for (const a of new Set(b.allies)) ps.push(idx(`a${b.me}:${a}`, DUEL.ally));
    const v = p * (1 - p); return { w: k * v, r: ((b.won ? 1 : 0) - p) / v, ps };
  });
  const at: { g: number; c: number }[][] = val.map(() => []);
  games.forEach((g, i) => { const n = new Map<number, number>(); for (const p of g.ps) n.set(p, (n.get(p) ?? 0) + 1); n.forEach((c, p) => at[p].push({ g: i, c })); });
  for (let it = 0; it < 60; it++) {
    let move = 0;
    for (let j = 0; j < val.length; j++) {
      let a = 0, b = K[j]; for (const { g, c } of at[j]) { const x = games[g]; a += x.w * c * (x.r + c * val[j]); b += x.w * c * c; }
      const d = a / b - val[j]; val[j] += d; move = Math.max(move, Math.abs(d)); for (const { g, c } of at[j]) games[g].r -= c * d;
    }
    if (move < 1e-5) break;
  }
  for (const [k, i] of ix) { const id = k.slice(1); if (k[0] === 'f') out.foe.set(+id, val[i]); else (k[0] === 'p' ? out.pair : k[0] === 'c' ? out.cls : out.ally).set(id, val[i]); }
  return out;
}
/** Поправка к паре для выбора бойца. Общая трудность соперника сюда не входит: она одинакова для любого моего бойца. */
export const duelZ = (d: Duels, me: number, foe: number, clsOf?: (id: number) => string | undefined) => clamp((d.pair.get(`${me}:${foe}`) ?? 0) + (d.cls.get(`${me}:${clsOf?.(foe)}`) ?? 0), DUEL.cap);
export const allyZ = (d: Duels, me: number, ally: number) => clamp(d.ally.get(`${me}:${ally}`) ?? 0, DUEL.capAlly);
/** Насколько против героя тяжело: общая трудность плюс пары с бойцами, которых игрок обычно берёт. */
export function hardZ(d: Duels, foe: number, clsOf?: (id: number) => string | undefined): number {
  let s = 0, w = 0; for (const [me, k] of d.use) { s += k * ((d.pair.get(`${me}:${foe}`) ?? 0) + (d.cls.get(`${me}:${clsOf?.(foe)}`) ?? 0)); w += k; }
  return clamp(-((d.foe.get(foe) ?? 0) + (w ? s / w : 0)), DUEL.ban);
}
/** Ненулевые поправки по внутренним номерам модели: [мой боец, другой, логиты]. */
export type Sparse = [number, number, number][];
export function sparse(m: Pick<Model, 'ids' | 'ix'>, d: Duels, clsOf?: (id: number) => string | undefined): { foe: Sparse; ally: Sparse } {
  const r = (x: number) => Math.round(x * 1000) / 1000, foe: Sparse = [], ally: Sparse = [];
  for (const me of d.use.keys()) { const i = m.ix.get(me); if (i === undefined) continue; m.ids.forEach((id, j) => { const z = r(duelZ(d, me, id, clsOf)), a = r(allyZ(d, me, id)); if (Math.abs(z) >= 0.004) foe.push([i, j, z]); if (Math.abs(a) >= 0.004) ally.push([i, j, a]); }); }
  return { foe, ally };
}
