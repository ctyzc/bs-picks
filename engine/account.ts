import { L } from './i18n.ts';
// Профиль игрока: кого можно взять и какие поправки к силе. Поправки — оценка, не статистика.
export interface PlayerBrawler {
  id: number; name: string; power: number; trophies: number; highestTrophies: number; prestigeLevel?: number;
  gadgets: { id: number }[]; starPowers: { id: number }[]; gears: { id: number }[]; hyperCharges?: { id: number }[];
  buffies?: { gadget?: boolean; starPower?: boolean; hyperCharge?: boolean };
}
/** icon: номер аватарки в игре. */
export interface Profile { tag: string; name: string; icon?: number; trophies: number; rankedRank?: number; rankedElo?: number; rankedRankName?: string; brawlers: PlayerBrawler[]; fetched?: number }
export interface Ready { playable: boolean; trial: boolean; bonus: number; missing: string[] }
const BASE = 16_000_000;
export const RANKED_POWER = 11;

/** Что у бойца вообще бывает. Не существующее в игре не считаем недостающим. */
export interface Avail { gadgets: number; stars: number; hyper: boolean; buffies: [gadget: boolean, star: boolean, hyper: boolean] }
export function availOf(cat: { starPowers: unknown[]; gadgets: unknown[]; hyperCharges?: unknown[] } | undefined, seed: Set<number>, seen: Record<string, number[]> | undefined, id: number): Avail {
  const s = seen?.[id], known = seed.has(id);
  // баффи: либо боец в списке вики, либо эта баффи хоть у кого-то реально встретилась в профилях
  const has = (k: number) => known || (s?.[k] ?? 0) > 0;
  return { gadgets: cat?.gadgets.length ?? 0, stars: cat?.starPowers.length ?? 0, hyper: !!cat?.hyperCharges?.length, buffies: [has(0), has(1), has(2)] };
}
/** exp получает прикидку по кубкам и возвращает поправку с учётом побед игрока; без истории остаётся прикидка. */
export function readiness(p: Profile, id: number, trial: Set<number>, av: Avail, exp?: (pre: number) => number): Ready {
  const b = p.brawlers.find((x) => x.id === BASE + id);
  // бесплатный боец сезона приходит полностью прокачанным
  if (trial.has(id) && (!b || b.power < RANKED_POWER)) return { playable: true, trial: true, bonus: exp?.(0) ?? 0, missing: [] };
  if (!b) return { playable: false, trial: false, bonus: 0, missing: [L('боец не открыт', 'not unlocked')] };
  if (b.power < RANKED_POWER) return { playable: false, trial: false, bonus: 0, missing: [L(`сила ${b.power} из ${RANKED_POWER}`, `power ${b.power} of ${RANKED_POWER}`)] };
  let z = 0; const missing: string[] = [];
  if (av.gadgets && !b.gadgets.length) { z -= 0.07; missing.push(L('нет гаджета', 'no gadget')); } else if (b.gadgets.length < Math.min(2, av.gadgets)) { z -= 0.01; missing.push(L('один гаджет', 'one gadget')); }
  if (av.stars && !b.starPowers.length) { z -= 0.07; missing.push(L('нет пассивки', 'no star power')); } else if (b.starPowers.length < Math.min(2, av.stars)) { z -= 0.01; missing.push(L('одна пассивка', 'one star power')); }
  if (av.hyper && !b.hyperCharges?.length) { z -= 0.1; missing.push(L('нет гиперзаряда', 'no hypercharge')); }
  if (b.gears.length < 2) { z -= 0.03 * (2 - b.gears.length); missing.push(L(`снаряжение ${b.gears.length} из 2`, `gears ${b.gears.length} of 2`)); }
  const all = av.buffies.filter(Boolean).length;
  if (all && b.buffies) {
    const own = [b.buffies.gadget, b.buffies.starPower, b.buffies.hyperCharge].filter((x, k) => x && av.buffies[k]).length;
    if (own < all) { z -= 0.02 * (all - own); missing.push(L(`баффи ${own} из ${all}`, `buffies ${own} of ${all}`)); }
  }
  // кубки дают не больше +0.06
  const pre = Math.min(0.06, Math.max(0, (b.highestTrophies - 500) / 25000)) - (b.highestTrophies < 300 ? 0.04 : 0);
  z += exp ? exp(pre) : pre;
  return { playable: true, trial: false, bonus: Math.max(exp ? -0.5 : -0.3, Math.min(exp === undefined ? 0.08 : 0.15, z)), missing };
}
/** id бойцов, которые у игрока самого на 11 силе. Бесплатные бойцы сезона сюда не входят. */
export const maxed = (p: Profile | null): Set<number> => new Set((p?.brawlers ?? []).filter((b) => b.power >= RANKED_POWER).map((b) => b.id - BASE));
const CHARS = '0289PYLQGRJCUV';
/** Тег в виде #ABC, либо null. Буква O в тегах всегда ноль. */
export function cleanTag(s: string): string | null {
  const t = s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0');
  return t.length >= 3 && t.length <= 12 && [...t].every((c) => CHARS.includes(c)) ? '#' + t : null;
}
