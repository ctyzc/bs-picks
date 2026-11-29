// Проба API. Логи Actions открыты всем, поэтому теги и имена игроков не печатаются.
import { get, encTag, counters, lastHeaders } from './api.ts';

const HIDE = new Set(['tag', 'name', 'nameColor']);
function scrub(v: any, path = ''): any {
  if (Array.isArray(v)) return v.map((x) => scrub(x, path));
  if (v && typeof v === 'object') {
    const isPerson = 'tag' in v;
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, isPerson && HIDE.has(k) ? '***' : k === 'club' ? '***' : scrub(x, path + '.' + k)]),
    );
  }
  return v;
}
const tally = () => {
  const m = new Map<string, number>();
  return {
    add: (k: unknown) => m.set(String(k), (m.get(String(k)) ?? 0) + 1),
    out: (n = 40) => JSON.stringify(Object.fromEntries([...m].sort((a, b) => b[1] - a[1]).slice(0, n))),
  };
};
const h = (s: string) => console.log('\n=== ' + s);

const lb = await get<any>('/rankings/global/players?limit=200');
h('rankings'); console.log(lb?.items?.length, Object.keys(lb?.items?.[0] ?? {}));
console.log('headers', [...(lastHeaders ?? [])].map(([k]) => k).join(','));

const types = tally(), modes = tally(), maps = tally(), ranks = tally(), powers = tally(), results = tally();
const keysBattle = tally(), keysPlayer = tally(), stat = tally(), banned = tally(), gaps = tally(), perLog = tally(), days = tally();
let sample: any = null, rankedLogs = 0;
const queue: string[] = (lb?.items ?? []).map((x: any) => x.tag);
const seen = new Set(queue);
const pairs: any[] = [];

for (let i = 0; i < Number(process.env.PROBE_LOGS ?? 150) && queue.length; i++) {
  // половина из лидеров, дальше предпочитаем найденных в ранкеде
  const tag = queue.shift()!;
  const log = await get<any>(`/players/${encTag(tag)}/battlelog`);
  if (!log) continue;
  const ranked = log.items.filter((b: any) => /ranked/i.test(b.battle?.type ?? '') && b.battle.type !== 'ranked');
  for (const b of log.items) types.add(b.battle?.type);
  perLog.add(ranked.length);
  if (ranked.length) rankedLogs++;
  let prev: any = null;
  for (const b of ranked) {
    sample ??= b;
    days.add(b.battleTime.slice(0, 8));
    modes.add(b.battle.mode + '/' + b.event.mode);
    maps.add(b.event.map + '|' + b.event.mode + '|' + b.event.id);
    results.add(`${b.battle.result}/tc=${b.battle.trophyChange}`);
    Object.keys(b.battle).forEach((k) => keysBattle.add(k));
    for (const p of b.battle.teams?.flat() ?? []) {
      Object.keys(p).forEach((k) => keysPlayer.add(k));
      ranks.add(p.brawler?.trophies); powers.add(p.brawler?.power);
      banned.add(p.bannedBrawler === undefined ? 'нет поля' : p.bannedBrawler === null ? 'null' : 'есть');
      if (p.stats) { stat.add(Object.keys(p.stats).join()); stat.add('modeStat:' + p.stats.modeStat?.type + '@' + b.event.mode); }
      if (!seen.has(p.tag)) { seen.add(p.tag); queue.unshift(p.tag); }
    }
    const roster = JSON.stringify(b.battle.teams?.flat().map((p: any) => p.tag + p.brawler?.id).sort());
    if (prev && prev.roster === roster) gaps.add('тот же состав и бойцы, разрыв мин ' + Math.round((prev.t - Date.parse(iso(b.battleTime))) / 60000));
    prev = { roster, t: Date.parse(iso(b.battleTime)) };
  }
  if (ranked.length && pairs.length < 25) {
    const p = await get<any>(`/players/${encTag(tag)}`);
    const me = ranked[0].battle.teams?.flat().find((x: any) => x.tag === tag);
    const own = p?.brawlers?.find((x: any) => x.id === me?.brawler?.id);
    if (p) pairs.push({ logTrophies: me?.brawler?.trophies, logPower: me?.brawler?.power, ownPower: own?.power ?? 'нет бойца', rank: p.rankedRank, rankName: p.rankedRankName, elo: p.rankedElo, season: p.rankedSeasonId, _p: p });
  }
}
function iso(t: string) { return t.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6'); }

h('типы боёв'); console.log(types.out());
h('логов с ранкедом / ранговых на лог'); console.log(rankedLogs, perLog.out());
h('режимы'); console.log(modes.out());
h('карты'); console.log(maps.out(60));
h('brawler.trophies в ранкеде'); console.log(ranks.out(40));
h('brawler.power'); console.log(powers.out());
h('результаты'); console.log(results.out(20));
h('ключи battle / player'); console.log(keysBattle.out(), keysPlayer.out());
h('баны'); console.log(banned.out());
h('статистика'); console.log(stat.out());
h('повторы состава подряд'); console.log(gaps.out(15));
h('дни'); console.log(days.out());
h('ранг: лог против профиля'); for (const { _p, ...x } of pairs) console.log(JSON.stringify(x));
h('пример боя (без тегов и имён)'); console.log(JSON.stringify(scrub(sample), null, 1));
h('профиль: ключи и два бойца');
const p0 = pairs[0]?._p;
if (p0) { console.log(Object.keys(p0).join()); console.log(JSON.stringify(scrub(p0.brawlers.filter((b: any) => b.power === 11).slice(0, 2)), null, 1)); }
h('каталог'); const cat = await get<any>('/brawlers'); console.log(cat?.items?.length, JSON.stringify(cat?.items?.slice(-1)), cat?.items?.map((x: any) => x.name).join('|'));
h('счётчики'); console.log(JSON.stringify({ ...counters, avgMs: Math.round(counters.ms / Math.max(1, counters.ok)) }));
