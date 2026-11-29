// Профиль игрока: кого можно взять и какие поправки к силе. Поправки — оценка, не статистика.
export interface PlayerBrawler {
  id: number; name: string; power: number; trophies: number; highestTrophies: number; prestigeLevel?: number;
  gadgets: { id: number }[]; starPowers: { id: number }[]; gears: { id: number }[]; hyperCharges?: { id: number }[];
  buffies?: { gadget?: boolean; starPower?: boolean; hyperCharge?: boolean };
}
export interface Profile { tag: string; name: string; trophies: number; rankedRank?: number; rankedElo?: number; rankedRankName?: string; brawlers: PlayerBrawler[]; fetched?: number }
export interface Ready { playable: boolean; trial: boolean; bonus: number; missing: string[] }
const BASE = 16_000_000;
export const RANKED_POWER = 11;

export function readiness(p: Profile, id: number, trial: Set<number>, hasHyper = true): Ready {
  const b = p.brawlers.find((x) => x.id === BASE + id);
  // бесплатный боец сезона приходит полностью прокачанным
  if (trial.has(id) && (!b || b.power < RANKED_POWER)) return { playable: true, trial: true, bonus: 0, missing: [] };
  if (!b) return { playable: false, trial: false, bonus: 0, missing: ['боец не открыт'] };
  if (b.power < RANKED_POWER) return { playable: false, trial: false, bonus: 0, missing: [`сила ${b.power} из ${RANKED_POWER}`] };
  let z = 0; const missing: string[] = [];
  if (!b.gadgets.length) { z -= 0.07; missing.push('нет гаджета'); } else if (b.gadgets.length < 2) { z -= 0.01; missing.push('один гаджет'); }
  if (!b.starPowers.length) { z -= 0.07; missing.push('нет пассивки'); } else if (b.starPowers.length < 2) { z -= 0.01; missing.push('одна пассивка'); }
  if (hasHyper && !b.hyperCharges?.length) { z -= 0.1; missing.push('нет гиперзаряда'); }
  if (b.gears.length < 2) { z -= 0.03 * (2 - b.gears.length); missing.push(`снаряжение ${b.gears.length} из 2`); }
  if (b.buffies) {
    const lack = (['gadget', 'starPower', 'hyperCharge'] as const).filter((k) => b.buffies![k] === false).length;
    if (lack) { z -= 0.02 * lack; missing.push(`баффи ${3 - lack} из 3`); }
  }
  // опыт: кубки на бойце; не больше +0.06
  z += Math.min(0.06, Math.max(0, (b.highestTrophies - 500) / 25000)) - (b.highestTrophies < 300 ? 0.04 : 0);
  return { playable: true, trial: false, bonus: Math.max(-0.3, Math.min(0.08, z)), missing };
}
const CHARS = '0289PYLQGRJCUV';
/** Тег в виде #ABC, либо null. Буква O в тегах всегда ноль. */
export function cleanTag(s: string): string | null {
  const t = s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0');
  return t.length >= 3 && t.length <= 12 && [...t].every((c) => CHARS.includes(c)) ? '#' + t : null;
}
