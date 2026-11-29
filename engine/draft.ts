// Просчёт драфта: кого взять с учётом ответов, кого банить, чем объяснить.
import { marginal, sig, value, type MapView } from './model.ts';

export type Side = 'us' | 'them';
/** snake — с Mythic: пик по очереди 1-2-2-1. blind — ниже: пики врага не видны. */
export type Format = 'snake' | 'blind';
export interface Draft {
  first: Side; format: Format;
  us: number[]; them: number[]; bans: number[];
  /** Кого нельзя брать на текущем нашем слоте (аккаунт), и поправки к силе в логитах. */
  allowed?: (i: number) => boolean; bonus?: (i: number) => number;
}
export const ORDER = (first: Side): Side[] => { const s: Side = first === 'us' ? 'them' : 'us'; return [first, s, s, first, first, s]; };
/** Чей пик следующий; null — состав полон. */
export function turn(d: Pick<Draft, 'first' | 'format' | 'us' | 'them'>): Side | null {
  const { us, them } = d;
  if (us.length === 3 && them.length === 3) return null;
  if (d.format === 'blind') return us.length < 3 ? 'us' : 'them';
  // слот мог быть заполнен не по порядку — берём первый шаг очереди, которого ещё не хватает
  let u = 0, t = 0;
  for (const s of ORDER(d.first)) { if (s === 'us') { if (++u > us.length) return 'us'; } else if (++t > them.length) return 'them'; }
  return null;
}
// по одному числу на каждый из шести пиков: обрыв раньше конца смещал бы прогноз
const WIDTH = [8, 5, 4, 3, 2, 2];
const TEMP = 0.11;

/** Ожидаемая ценность позиции для нас при разумной игре обеих сторон. */
function expect(v: MapView, d: Pick<Draft, 'first' | 'format'>, us: number[], them: number[], used: Uint8Array, depth: number): number {
  const t = turn({ ...d, us, them });
  if (!t || depth >= WIDTH.length) return value(v, us, them);
  const own = t === 'us' ? us : them, foe = t === 'us' ? them : us, w = WIDTH[depth];
  const top: number[] = [], sc: number[] = [];
  for (let c = 0; c < v.n; c++) {
    if (used[c]) continue;
    // популярность важна: люди берут то, что умеют
    const s = marginal(v, c, own, foe) + 0.05 * Math.log(v.pop[c] * v.n);
    if (top.length < w || s > sc[sc.length - 1]) {
      let k = sc.length; while (k > 0 && sc[k - 1] < s) k--;
      sc.splice(k, 0, s); top.splice(k, 0, c);
      if (top.length > w) { top.pop(); sc.pop(); }
    }
  }
  let sum = 0, acc = 0;
  for (let k = 0; k < top.length; k++) {
    const p = Math.exp((sc[k] - sc[0]) / TEMP);
    used[top[k]] = 1;
    const val = t === 'us' ? expect(v, d, [...us, top[k]], them, used, depth + 1) : expect(v, d, us, [...them, top[k]], used, depth + 1);
    used[top[k]] = 0;
    sum += p; acc += p * val;
  }
  return sum ? acc / sum : value(v, us, them);
}
const usedOf = (v: MapView, d: Draft) => { const u = new Uint8Array(v.n); for (const i of [...d.us, ...d.them, ...d.bans]) u[i] = 1; return u; };

export const outlook = (v: MapView, d: Draft) => (d.format === 'blind' ? value(v, d.us, d.them) : expect(v, d, d.us, d.them, usedOf(v, d), 0));

/** Осторожность к редким бойцам: их берут в основном те, кто ими живёт, поэтому винрейт завышен. */
export const caution = (n: number) => -0.14 / (1 + n / 30);

export interface Reason { kind: 'map' | 'vs' | 'with' | 'risk' | 'safe' | 'acc'; who?: number; delta: number; n?: number }
export interface Advice { i: number; win: number; z: number; now: number; reasons: Reason[] }

/** Лучшие пики для нас на текущем ходу. */
export function suggest(v: MapView, d: Draft, pool = 36): Advice[] {
  const used = usedOf(v, d), bonus = (i: number) => (d.bonus?.(i) ?? 0) + caution(v.pick[i]);
  const cand: [number, number][] = [];
  for (let c = 0; c < v.n; c++) if (!used[c] && (!d.allowed || d.allowed(c))) cand.push([c, marginal(v, c, d.us, d.them) + bonus(c)]);
  cand.sort((a, b) => b[1] - a[1]);
  const base = value(v, d.us, d.them);
  const out = cand.slice(0, pool).map(([c]) => {
    const us = [...d.us, c];
    used[c] = 1;
    const z = (d.format === 'blind' ? value(v, us, d.them) : expect(v, d, us, d.them, used, 0)) + bonus(c);
    used[c] = 0;
    return { i: c, z, win: sig(z), now: value(v, us, d.them) - base, reasons: [] as Reason[] };
  });
  out.sort((a, b) => b.z - a.z);
  for (const a of out.slice(0, 12)) a.reasons = reasons(v, d, a.i, a.z - value(v, [...d.us, a.i], d.them) - bonus(a.i));
  return out;
}
/** Что может взять враг: пригодится на его ходу. */
export function enemyThreats(v: MapView, d: Draft): Advice[] {
  const used = usedOf(v, d), out: Advice[] = [];
  for (let c = 0; c < v.n; c++) if (!used[c]) {
    const now = marginal(v, c, d.them, d.us) + caution(v.pick[c]);
    out.push({ i: c, now, z: now + 0.05 * Math.log(v.pop[c] * v.n), win: sig(value(v, d.us, [...d.them, c])), reasons: [] });
  }
  return out.sort((a, b) => b.z - a.z).slice(0, 12).map((a) => ({ ...a, reasons: reasons(v, { ...d, us: d.them, them: d.us }, a.i, 0) }));
}
export function reasons(v: MapView, d: Draft, c: number, future: number): Reason[] {
  const r: Reason[] = [{ kind: 'map', delta: v.str[c], n: v.pick[c] }];
  for (const j of d.them) r.push({ kind: 'vs', who: j, delta: v.mat[c * v.n + j] });
  for (const i of d.us) r.push({ kind: 'with', who: i, delta: v.syn[c * v.n + i] });
  const b = d.bonus?.(c) ?? 0;
  if (Math.abs(b) >= 0.01) r.push({ kind: 'acc', delta: b });
  if (d.format === 'snake' && d.them.length < 3) {
    // самый опасный из вероятных ответов
    let worst = -1, ws = 0;
    const used = usedOf(v, d);
    for (let j = 0; j < v.n; j++) if (!used[j] && j !== c && v.pop[j] * v.n > 0.6) { const s = v.mat[j * v.n + c]; if (s > ws) { ws = s; worst = j; } }
    if (worst >= 0 && ws > 0.06) r.push({ kind: 'risk', who: worst, delta: -ws });
    else if (worst >= 0) r.push({ kind: 'safe', delta: future });
  }
  return r;
}
export interface BanAdvice { i: number; score: number; threat: number; hard: boolean; banRate: number }
/** Бан: насколько боец опаснее замены, с какой вероятностью он достанется врагу, есть ли у нас ответ. */
export function suggestBans(v: MapView, d: Draft): BanAdvice[] {
  const used = usedOf(v, d);
  const free: number[] = []; for (let c = 0; c < v.n; c++) if (!used[c]) free.push(c);
  const s = free.map((c) => v.str[c]).sort((a, b) => b - a), repl = s[Math.min(14, s.length - 1)] ?? 0;
  const totalBan = v.ban.reduce((a, b) => a + b, 0) || 1;
  const out = free.map((c) => {
    const gain = v.str[c] + caution(v.pick[c]) - repl + d.us.reduce((q, i) => q + v.mat[c * v.n + i], 0);
    let ans = 0;
    const best = free.filter((j) => j !== c && (!d.allowed || d.allowed(j)) && v.str[j] > repl - 0.25).map((j) => v.mat[j * v.n + c]).sort((a, b) => b - a).slice(0, 4);
    if (best.length) ans = best.reduce((a, b) => a + b, 0) / best.length;
    // при первом пике самый сильный достанется нам, поэтому бан сверхсильного менее нужен
    const canTake = !d.allowed || d.allowed(c);
    const rank = s.filter((x) => x > v.str[c]).length;
    const us = d.format === 'snake' && d.first === 'us' && canTake && rank < 2 ? 0.45 : d.format === 'snake' && d.first === 'them' ? 0 : 0.15;
    const likely = Math.min(1, 0.35 + 8 * v.pop[c]);
    const threat = (gain - 0.5 * ans) * likely;
    return { i: c, score: threat * (1 - us), threat: gain, hard: ans < 0.04, banRate: v.ban[c] / totalBan };
  });
  return out.sort((a, b) => b.score - a.score).slice(0, 15);
}
