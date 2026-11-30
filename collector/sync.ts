// Подтягивает то, чего нет в knowledge/: новые карты, новых бойцов, даты патчей. Сбой любой части не мешает остальным.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import type { GameMap } from '../engine/knowledge.ts';
import { NAMES } from '../knowledge/names.ts';
import { clean, compose, extract, features, kitFrom, knownTheme, readable, relative, trusted } from './maptiles.ts';
import { mergePatches, parsePatches, type Patch } from './patches.ts';
import { readRows, type MapInfo } from './store.ts';
import { abilitiesRu, findBrawlerRu, findMapRu, page } from './wiki.ts';

const DATA = process.env.DATA_DIR ?? '.data', root = new URL('..', import.meta.url), MODES = ['gemGrab', 'brawlBall', 'heist', 'bounty', 'knockout', 'hotZone'];
const MIN_GAMES = +(process.env.SYNC_MIN_GAMES ?? 60), TRY_AGAIN = 3 * 864e5;
const json = <T>(p: string, d: T): T => { try { return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : d; } catch { return d; } };
const kb = <T>(f: string): T => JSON.parse(readFileSync(new URL(`knowledge/${f}`, root), 'utf8')) as T;
export interface ExtraMap { id: number; name: string; mode: string; ru?: string; img: boolean; redrawn?: boolean; grid?: string[]; f?: Record<string, number>; z?: Record<string, number>; tried: number }
export interface ExtraBrawler { en: string; ru?: string; cls?: string; abilities: Record<string, string>; tried: number }
mkdirSync(`${DATA}/extra/maps`, { recursive: true });
const file = `${DATA}/extra/extra.json`, extra = json<{ maps: Record<string, ExtraMap>; brawlers: Record<string, ExtraBrawler> }>(file, { maps: {}, brawlers: {} });
const now = Date.now(), log: string[] = [];
const part = async (name: string, f: () => Promise<void>) => { try { await f(); } catch (e) { console.log(`::warning::${name}: ${(e as Error).message}`); } };
const cat = json<{ id: number; name: string; starPowers: { id: number }[]; gadgets: { id: number }[]; hyperCharges?: { id: number }[] }[]>(`${DATA}/catalog.json`, []);

await part('карты', async () => {
  const base = kb<GameMap[]>('maps.json'), maps = json<MapInfo[]>(`${DATA}/maps.json`, []), cnt = new Map<number, number>();
  for (const r of readRows(DATA)) if (now - Date.parse(r.day) < 5 * 864e5) cnt.set(r.map, (cnt.get(r.map) ?? 0) + 1);
  let kit: ReturnType<typeof kitFrom> | null = null;
  for (const [i, m] of maps.entries()) {
    if (!MODES.includes(m.mode) || base.some((b) => b.id === m.id) || (cnt.get(i) ?? 0) < MIN_GAMES) continue;
    const old = extra.maps[m.id];
    if (old && ((old.img && old.ru) || now - old.tried < TRY_AGAIN)) continue;
    const e: ExtraMap = { ...(old ?? { img: false }), id: m.id, name: m.name, mode: m.mode, tried: now };
    if (!e.img) {
      const r = await fetch(`https://cdn.brawlify.com/maps/regular/${m.id}.png`, { signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (r?.ok) {
        let bytes: Buffer = Buffer.from(await r.arrayBuffer());
        const png = PNG.sync.read(bytes);
        if (readable(png) && knownTheme(png)) {
          const { grid, bad } = clean(extract(png), m.mode), f = features(grid);
          if (trusted(bad, f, m.mode)) { kit ??= kitFrom((id) => PNG.sync.read(readFileSync(new URL(`web/public/maps/${id}.png`, root))), base); bytes = PNG.sync.write(compose(grid, m.mode, kit), { deflateLevel: 9 }); Object.assign(e, { grid, f, z: relative(f, base), redrawn: true }); }
        }
        writeFileSync(`${DATA}/extra/maps/${m.id}.png`, bytes); e.img = true;
      }
    }
    e.ru ??= (await findMapRu(m.name)) ?? undefined;
    extra.maps[m.id] = e; log.push(`карта ${m.name} (${e.ru ?? 'без русского имени'}, ${e.redrawn ? 'перерисована' : e.img ? 'исходная картинка' : 'без картинки'})`);
  }
});
await part('бойцы', async () => {
  const known = new Set(readFileSync(new URL('knowledge/brawlers.txt', root), 'utf8').split('\n').filter((l) => /^\d/.test(l)).map((l) => +l.split('~')[0]));
  const CLS: Record<string, string> = { Tank: 'T', Assassin: 'A', Marksman: 'S', Artillery: 'R', Controller: 'C', 'Damage Dealer': 'D', Support: 'U' };
  let list: { id: number; class?: { name: string } }[] | null = null;
  for (const c of cat) {
    const id = c.id - 16_000_000, old = extra.brawlers[id];
    if (known.has(id) || (old && ((old.ru && Object.keys(old.abilities).length >= 4) || now - old.tried < TRY_AGAIN))) continue;
    list ??= ((await (await fetch('https://api.brawlapi.com/v1/brawlers', { signal: AbortSignal.timeout(20000) })).json()) as { list: typeof list }).list ?? [];
    const en = NAMES[id]?.[1] ?? c.name.toLowerCase().replace(/(^|[\s.&-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
    const e: ExtraBrawler = { en, cls: CLS[list!.find((x) => x.id === c.id)?.class?.name ?? ''], abilities: old?.abilities ?? {}, ru: old?.ru ?? (await findBrawlerRu(en)) ?? NAMES[id]?.[0], tried: now };
    const text = e.ru ? await page('ru', e.ru) : null;
    if (text) { const a = abilitiesRu(text); [[c.starPowers, a.sp], [c.gadgets, a.g], [c.hyperCharges ?? [], a.hc]].forEach(([it, n]) => { if (it.length === n.length) (it as { id: number }[]).forEach((x, k) => (e.abilities[x.id] = (n as string[])[k])); }); }
    extra.brawlers[id] = e; log.push(`боец ${en} (${e.ru ?? 'без русского имени'}, названий способностей ${Object.keys(e.abilities).length})`);
  }
});
await part('патчи', async () => {
  const pf = `${DATA}/patches.json`, known = json<Patch[]>(pf, []), day = new Date(now).toISOString().slice(0, 10), year = new Date(now).getUTCFullYear();
  const names = new Map(cat.map((c) => [c.name.toUpperCase(), c.id - 16_000_000]));
  const text = await page('en', `Version History/${year}`);
  if (!text) { console.log('::warning::патчи: страница вики не прочиталась, остаются прежние'); return; }
  const merged = mergePatches(known, parsePatches(text, year, day, names, day), kb<Patch[]>('patches.json'));
  if (merged.length > known.length) log.push(`патчей стало ${merged.length}: ${merged.slice(known.length).map((p) => `${p.date} ${p.name}`).join('; ')}`);
  writeFileSync(pf, JSON.stringify(merged));
});
writeFileSync(file, JSON.stringify(extra));
console.log('синхронизация:', log.length ? log.join(' | ') : 'нового нет');
