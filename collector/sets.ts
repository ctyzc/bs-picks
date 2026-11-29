// Склейка раундов ранкеда в один результат драфта.
export interface ApiPlayer {
  tag: string;
  brawler: { id: number; name: string; power: number; trophies: number };
  bannedBrawler?: { id: number } | null;
  stats?: { kills: number; deaths: number; damageDealt: number; healing: number; damageTaken: number; modeStat?: { type: string; value: number } | null } | null;
}
export interface ApiBattle {
  battleTime: string;
  event: { id: number; mode: string; map: string | null };
  battle: { mode: string; type: string; result?: string; duration?: number; teams?: ApiPlayer[][] };
}
export interface DraftSet {
  /** Время последнего раунда, мс. Одинаково в логах всех шести игроков. */
  time: number;
  key: string;
  mapId: number; map: string; mode: string;
  /** Средний ранг шестерых, 1..22. */
  rank: number;
  a: number[]; b: number[];
  bansA: number[]; bansB: number[];
  winsA: number; winsB: number;
  players: { id: number; kills: number; deaths: number; dmg: number; heal: number; taken: number; rounds: number }[];
  tags: string[]; ranks: number[];
}

export const parseTime = (t: string) =>
  Date.parse(t.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6'));

export const MYTHIC = 13;
const MAX_GAP = 9 * 60_000;
const OPEN_WINDOW = 12 * 60_000;
const BRAWLER_BASE = 16_000_000;

/** Бой засчитываем, только если это полноценный ранкед 3 на 3 с известной картой. */
export function isRanked(b: ApiBattle) {
  return b.battle?.type === 'soloRanked' && !!b.event?.map && b.battle.teams?.length === 2 &&
    b.battle.teams.every((t) => t.length === 3 && t.every((p) => p.brawler && p.brawler.power >= 1));
}

const rosterKey = (b: ApiBattle) =>
  b.event.id + ':' + b.battle.teams!.flat().map((p) => p.tag + '/' + p.brawler.id).sort().join();

export function groupSets(items: ApiBattle[], tag: string, now: number): DraftSet[] {
  // лог идёт от новых к старым
  const groups: { rounds: ApiBattle[]; oldest: boolean }[] = [];
  let prev: { key: string; t: number } | null = null;
  items.forEach((b, i) => {
    if (!isRanked(b)) { prev = null; return; }
    const key = rosterKey(b), t = parseTime(b.battleTime);
    if (prev && prev.key === key && prev.t - t <= MAX_GAP) groups[groups.length - 1].rounds.push(b);
    else groups.push({ rounds: [b], oldest: false });
    if (i === items.length - 1) groups[groups.length - 1].oldest = true;
    prev = { key, t };
  });

  const out: DraftSet[] = [];
  for (const { rounds, oldest } of groups) {
    const last = rounds[0];
    const time = parseTime(last.battleTime);
    // единая ориентация независимо от того, чей это лог
    const ordered = (b: ApiBattle) => {
      const [x, y] = b.battle.teams!;
      const min = (t: ApiPlayer[]) => t.map((p) => p.tag).sort()[0];
      return min(x) < min(y) ? [x, y] : [y, x];
    };
    const [A, B] = ordered(last);
    const all = [...A, ...B];
    const rank = all.reduce((s, p) => s + p.brawler.trophies, 0) / 6;
    let winsA = 0, winsB = 0;
    const acc = new Map(all.map((p) => [p.tag, { id: p.brawler.id - BRAWLER_BASE, kills: 0, deaths: 0, dmg: 0, heal: 0, taken: 0, rounds: 0 }]));
    for (const r of rounds) {
      const [ra] = ordered(r);
      const mineInA = ra.some((p) => p.tag === tag);
      if (r.battle.result === 'victory') mineInA ? winsA++ : winsB++;
      else if (r.battle.result === 'defeat') mineInA ? winsB++ : winsA++;
      for (const p of r.battle.teams!.flat()) {
        const s = acc.get(p.tag);
        if (!s || !p.stats) continue;
        s.kills += p.stats.kills; s.deaths += p.stats.deaths; s.dmg += p.stats.damageDealt;
        s.heal += p.stats.healing; s.taken += p.stats.damageTaken; s.rounds++;
      }
    }
    const decided = Math.max(winsA, winsB) >= 2;
    const bo3 = rank >= MYTHIC;
    if (winsA === winsB) continue;
    if (bo3 && !decided && (oldest || now - time < OPEN_WINDOW)) continue; // начало или конец матча не виден
    const ids = (t: ApiPlayer[]) => t.map((p) => p.brawler.id - BRAWLER_BASE).sort((m, n) => m - n);
    const bans = (t: ApiPlayer[]) => t.flatMap((p) => (p.bannedBrawler ? [p.bannedBrawler.id - BRAWLER_BASE] : []));
    out.push({
      time, key: last.battleTime + '|' + all.map((p) => p.tag).sort().join(),
      mapId: last.event.id, map: last.event.map!, mode: last.event.mode, rank,
      a: ids(A), b: ids(B), bansA: bans(A), bansB: bans(B), winsA, winsB,
      players: [...acc.values()], tags: all.map((p) => p.tag), ranks: all.map((p) => p.brawler.trophies),
    });
  }
  return out;
}
