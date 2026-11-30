// Обход логов: от таблицы лидеров к соперникам и союзникам из ранкеда.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { get, encTag, counters, RateLimited } from './api.ts';
import { groupSets, type ApiBattle } from './sets.ts';
import { Store } from './store.ts';
import { decode, type RawModel } from '../engine/model.ts';
import { cleanSums, meter, report } from './skill.ts';
import { keepBest, pickBatch, type Node } from './queue.ts';

const MINUTES = Number(process.env.COLLECT_MINUTES ?? 20);
const DATA = process.env.DATA_DIR ?? '.data';
const CACHE = process.env.CACHE_DIR ?? '.cache';
const MIN_RANK = 10;            // Diamond и выше
const REVISIT = 4 * 3600_000;   // не чаще раза в 4 часа: 25 боёв ранкеда набираются быстро
const MAX_TAGS = 60_000;
const WORKERS = 5;

mkdirSync(CACHE, { recursive: true });
const file = `${CACHE}/queue.json`;
const known = new Map<string, Node>(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
const store = new Store(DATA);
const end = Date.now() + MINUTES * 60_000;
const trial: Record<string, [number, number]> = {}; // боец: [проверено, ниже 11 в профиле]

const bf = `${DATA}/buffies.json`;
const seenBuffies: Record<string, number[]> = existsSync(bf) ? JSON.parse(readFileSync(bf, 'utf8')) : {};

for (const r of ['global', 'RU', 'DE', 'BR', 'US', 'JP', 'KR']) {
  if (known.size > 5000) break;
  const lb = await get<{ items: { tag: string }[] }>(`/rankings/${r}/players?limit=200`);
  for (const p of lb?.items ?? []) if (!known.has(p.tag)) known.set(p.tag, { r: 0, seen: 0, next: 0 });
}

// измерение мастерства: сбой здесь не должен мешать сбору
const skf = `${DATA}/skill.json`;
const skill = cleanSums((() => { try { return JSON.parse(readFileSync(skf, 'utf8')); } catch { return null; } })());
const measure = (() => { try { return meter(decode(JSON.parse(readFileSync(`${DATA}/model.json`, 'utf8')) as RawModel)); } catch { return null; } })();

let batch: string[] = [], stop = '';
async function visit(tag: string) {
  const now = Date.now();
  const node = known.get(tag)!, before = node.next ? node.next - REVISIT : 0;
  node.next = now + REVISIT;
  const log = await get<{ items: ApiBattle[] }>(`/players/${encTag(tag)}/battlelog`);
  if (!log?.items) return;
  const sets = groupSets(log.items, tag, now);
  try { measure?.(sets, tag, skill, before); } catch { /* измерение не важнее сбора */ }
  if (!sets.length) node.next = now + 4 * REVISIT;
  for (const s of sets) {
    if (s.rank < MIN_RANK) continue;
    store.add(s, now);
    s.tags.forEach((t, i) => {
      const k = known.get(t);
      if (!k) known.set(t, { r: s.ranks[i], seen: s.time, next: 0 });
      else if (s.time > k.seen) { k.seen = s.time; k.r = s.ranks[i]; }
    });
  }
  // Каждый 25-й визит: сверяем профиль с логом, чтобы найти бесплатных бойцов сезона.
  if (sets.length && Math.random() < 0.04) {
    const p = await get<{ brawlers: { id: number; power: number; buffies?: Record<string, boolean> }[] }>(`/players/${encTag(tag)}`);
    if (p?.brawlers) {
      for (const b of p.brawlers) ['gadget', 'starPower', 'hyperCharge'].forEach((k, i) => { if (b.buffies?.[k]) (seenBuffies[b.id - 16_000_000] ??= [0, 0, 0])[i]++; });
      const own = new Map(p.brawlers.map((b) => [b.id, b.power]));
      for (const b of log.items) {
        if (b.battle?.type !== 'soloRanked' || now - Date.parse(b.battleTime.replace(/^(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3')) > 3 * 864e5) continue;
        const me = b.battle.teams?.flat().find((x) => x.tag === tag);
        if (!me) continue;
        const c = (trial[me.brawler.id - 16_000_000] ??= [0, 0]);
        c[0]++;
        if ((own.get(me.brawler.id) ?? 0) < 11) c[1]++;
      }
    }
  }
}
async function worker() {
  while (!stop && Date.now() < end) {
    if (!batch.length) batch = pickBatch(known, 400, Date.now());
    const tag = batch.shift();
    if (!tag) { await new Promise((r) => setTimeout(r, 3000)); continue; }
    try { await visit(tag); }
    catch (e) { stop = e instanceof RateLimited ? 'лимит запросов' : String((e as Error).message); }
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));

store.save(Date.now());
const keep = keepBest(known, MAX_TAGS);
writeFileSync(file, JSON.stringify(keep));

// Бесплатные бойцы: складываем с прошлыми днями, старое затухает.
const tf = `${DATA}/trial.json`;
const old: Record<string, [number, number]> = existsSync(tf) ? JSON.parse(readFileSync(tf, 'utf8')) : {};
for (const k of new Set([...Object.keys(old), ...Object.keys(trial)])) {
  const o = old[k] ?? [0, 0], n = trial[k] ?? [0, 0];
  old[k] = [+(o[0] * 0.95 + n[0]).toFixed(2), +(o[1] * 0.95 + n[1]).toFixed(2)];
}
writeFileSync(tf, JSON.stringify(old));
console.log(JSON.stringify({ stop: stop || 'время вышло', added: store.added, dup: store.dup, queue: known.size, ...counters, avgMs: Math.round(counters.ms / Math.max(1, counters.ok)) }));
writeFileSync(skf, JSON.stringify(skill));
console.log('мастерство:', JSON.stringify(report(skill)));
if (stop && !store.added) process.exit(1);

writeFileSync(bf, JSON.stringify(seenBuffies));

// Каталог: актуальные бойцы, названия способностей, снаряжение (id 16000000+).
const cat = await get<{ items: unknown[] }>('/brawlers').catch(() => null);
if (cat?.items?.length) writeFileSync(`${DATA}/catalog.json`, JSON.stringify(cat.items));
