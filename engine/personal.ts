// Личная статистика: что говорят бои игрока сверх того, что предсказывает модель по составам.
import { caution, suggestBans, type BanAdvice, type Draft } from './draft.ts';
import { MY, type Marks } from './marks.ts';
import { duels, hardZ, type Duels } from './duel.ts';
import { dropBad, skills, skillZ, type Skill } from './skill.ts';
import { sig, value, viewFor, type MapView, type Model } from './model.ts';

/** Один матч глазами игрока. Тегов других игроков здесь нет. perf: убийства, смерти, урон, лечение, полученный урон, раунды; только свои. */
export interface Battle { t: number; map: number; rank: number; me: number; allies: number[]; foes: number[]; won: boolean; w: number; l: number; perf?: number[] | null; bans?: { us: number[]; them: number[] } | null }
/** z — насколько лучше ожидания в логитах, уже стянуто к нулю; n, wins — сырые числа. */
export interface Cell { n: number; wins: number; z: number }
export interface Hist { n: number; wins: number; level: number; me: Map<number, Cell>; foe: Map<number, Cell>; ally: Map<number, Cell>; map: Map<number, Cell>; skill: Map<number, Skill>; duel: Duels; clsOf?: (id: number) => string | undefined }
// столько «ничейных» наблюдений лежит на чаше весов до первого боя: чем больше, тем осторожнее вывод.
// один матч даёт около 0,25, поэтому у бойца вывод наполовину свой примерно после 160 матчей: при меньшем весе шум из 20 боёв выглядел бы мастерством
// для советов по бойцам есть engine/skill.ts; me здесь только для списков
const K = { level: 3, me: 40, foe: 40, ally: 40, map: 40 };
/** Меньше этого на экране пишем «мало боёв». */
export const ENOUGH = 5;
const clamp = (x: number, c: number) => Math.max(-c, Math.min(c, x));

export function analyze(m: Model, list: Battle[], o: { now?: number; clsOf?: (id: number) => string | undefined } = {}): Hist {
  const views = new Map<number, MapView>(), at = new Map(m.maps.map((x, i) => [x.id, i]));
  const rows = list.map((b) => {
    const mi = at.get(b.map), a = [b.me, ...b.allies].map((x) => m.ix.get(x)), f = b.foes.map((x) => m.ix.get(x));
    let z = 0;
    if (mi !== undefined && ![...a, ...f].includes(undefined)) {
      let v = views.get(mi); if (!v) views.set(mi, (v = viewFor(m, mi)));
      z = value(v, a as number[], f as number[]);
    }
    return { b, z };
  });
  // общий уровень игрока отделяем: подбор соперников у всех свой, а бойцов сравниваем между собой
  let e = 0, w = 0;
  for (const { b, z } of rows) { const p = sig(z); e += (b.won ? 1 : 0) - p; w += p * (1 - p); }
  const level = clamp(e / (w + K.level), 1);
  const side = (key: (b: Battle) => number[], k: number) => {
    const s = new Map<number, { n: number; wins: number; e: number; w: number }>();
    for (const { b, z } of rows) {
      const p = sig(z + level);
      for (const id of key(b)) { const c = s.get(id) ?? { n: 0, wins: 0, e: 0, w: 0 }; c.n++; if (b.won) c.wins++; c.e += (b.won ? 1 : 0) - p; c.w += p * (1 - p); s.set(id, c); }
    }
    return new Map([...s].map(([id, c]) => [id, { n: c.n, wins: c.wins, z: c.e / (c.w + k) }]));
  };
  const now = o.now ?? Date.now(), skill = skills(m, rows, level, now, o.clsOf);
  return { n: rows.length, wins: rows.filter((r) => r.b.won).length, level, me: side((b) => [b.me], K.me), foe: side((b) => b.foes, K.foe), ally: side((b) => b.allies, K.ally), map: side((b) => [b.map], K.map), skill, duel: duels(m, rows, level, (id) => skillZ(skill.get(id)), now, o.clsOf), clsOf: o.clsOf };
}
/** Поправка за опыт в советах. pre — прикидка по кубкам, пока боёв мало. */
export const expOf = (h: Hist, id: number, pre = 0) => skillZ(h.skill.get(id), pre);
/** Статистика советует не брать. Ручная отметка «мой боец» сильнее. */
export const isBad = (h: Hist | null | undefined, id: number, marks: Marks = {}) => h?.skill.get(id)?.grade === 'bad' && marks[id] !== 'my';
/** Насколько против бойца тяжелее обычного, с учётом того, кем игрок обычно играет. */
export const foeOf = (h: Hist, id: number) => hardZ(h.duel, id, h.clsOf);

export interface MyPick { id: number; win: number; map: number; acc: number; own?: Cell }
export interface MyBan extends BanAdvice { id: number; vs?: Cell }
/** Три бойца, с которыми на карте проще победить, и три, кого лучше забанить. */
export function forMap(m: Model, mi: number, o: { ready?: (id: number) => { playable: boolean; bonus: number }; hist?: Hist | null; marks?: Marks; d?: Pick<Draft, 'first' | 'us' | 'them' | 'bans'> } = {}): { picks: MyPick[]; bans: MyBan[] } {
  const v = viewFor(m, mi), d = o.d ?? { first: 'them' as const, us: [], them: [], bans: [] }, r = m.ids.map((id) => { const x = o.ready?.(id) ?? { playable: true, bonus: 0 }, k = o.marks?.[id]; return { playable: x.playable && k !== 'no', bonus: x.bonus + (k === 'my' ? MY : 0) }; });
  const tot = v.pick.reduce((a, b) => a + b, 0) || 1, mean = v.str.reduce((a, z, i) => a + z * v.pick[i], 0) / tot, gone = new Set([...d.us, ...d.them, ...d.bans]), can = dropBad(r.map((x) => x.playable), m.ids.map((id) => isBad(o.hist, id, o.marks)), gone);
  const picks = m.ids.map((id, i) => ({ i, id, z: v.str[i] - mean + caution(v.pick[i]) + r[i].bonus })).filter((x) => !gone.has(x.i) && can[x.i] && v.pick[x.i] >= 30).sort((a, b) => b.z - a.z).slice(0, 3);
  // одно и то же нельзя и брать, и банить: иначе в общей мете оба списка совпали бы
  const keep = new Set(picks.map((p) => p.i));
  const bans = suggestBans(v, { ...d, allowed: (i) => r[i].playable, foe: o.hist ? (i) => foeOf(o.hist!, m.ids[i]) : undefined }).filter((b) => b.threat > 0 && !keep.has(b.i) && v.pick[b.i] + v.ban[b.i] >= 30).slice(0, 3);
  return {
    picks: picks.map((p) => ({ id: p.id, win: sig(p.z), map: v.str[p.i] - mean, acc: r[p.i].bonus, own: o.hist?.me.get(p.id) })),
    bans: bans.map((b) => ({ ...b, id: m.ids[b.i], vs: o.hist?.foe.get(m.ids[b.i]) })),
  };
}

/** Драфт, доведённый до конца на сайте. */
export interface Result { k: string; t: number; map: number; me: number; us: number[]; them: number[]; win: number; advised: boolean; won: boolean | null; by?: 'me' | 'log' }
const same = (a: number[], b: number[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
/** Бой из лога, который подходит к драфту: та же карта, свой боец и оба состава, вскоре после драфта. */
export const matchOf = (r: Pick<Result, 't' | 'map' | 'me' | 'us' | 'them'>, list: Battle[]) =>
  list.filter((b) => b.map === r.map && b.me === r.me && b.t > r.t - 5 * 60_000 && b.t < r.t + 40 * 60_000 && same([b.me, ...b.allies], r.us) && same(b.foes, r.them)).sort((a, b) => a.t - b.t)[0] ?? null;
/** Ручную отметку лог не перебивает. Возвращает тот же массив, если менять нечего. */
export function settle(list: Result[], log: Battle[]): Result[] {
  let hit = false;
  const out = list.map((r) => { if (r.won !== null) return r; const b = matchOf(r, log); if (!b) return r; hit = true; return { ...r, won: b.won, by: 'log' as const }; });
  return hit ? out : list;
}
/** Новый итог драфта. Правка того же драфта заменяет запись, а не добавляет вторую. */
export function upsert(list: Result[], r: Result): Result[] {
  const i = list.findIndex((x) => x.k === r.k && r.t - x.t < 2 * 3600e3);
  if (i >= 0) return list[i].won !== null ? list : list.map((x, k) => (k === i ? { ...r, t: x.t } : x));
  const last = list.at(-1);
  // тот же законченный драфт открыт снова (перезагрузка, назавтра): новой записи не заводим
  if (last?.k === r.k) return list;
  if (last && last.won === null && last.map === r.map && r.t - last.t < 10 * 60_000) return [...list.slice(0, -1), r];
  return [...list, r].slice(-300);
}
export interface Score { n: number; wins: number; said: number }
/** С советами, с драфтом, но без совета, и вовсе без сайта. said — сколько побед обещала модель. */
export function score(list: Result[], log: Battle[]): { yes: Score; no: Score; off: Score } {
  const z = (): Score => ({ n: 0, wins: 0, said: 0 }), o = { yes: z(), no: z(), off: z() }, done = list.filter((r) => r.won !== null);
  for (const r of done) { const s = r.advised ? o.yes : o.no; s.n++; if (r.won) s.wins++; s.said += r.win; }
  for (const b of log) if (!list.some((r) => matchOf(r, [b]))) { o.off.n++; if (b.won) o.off.wins++; }
  return o;
}
