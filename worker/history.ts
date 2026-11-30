// История боёв подключённых аккаунтов.
import { groupSets, type ApiBattle } from '../collector/sets.ts';
import type { Battle } from '../engine/personal.ts';
export type { Battle };
export interface Stmt { bind(...v: unknown[]): Stmt; run(): Promise<unknown>; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }> }
export interface DB { prepare(sql: string): Stmt; batch(s: Stmt[]): Promise<unknown> }
// бесплатный D1: 50 запросов на запуск и 5 млн прочитанных строк в день, поэтому за запуск 15 аккаунтов
// по два запроса на каждый, а чистка раз в сутки
export const LIMITS = { accounts: 100, idleDays: 30, keepDays: 120, perCron: 15, gap: 18 * 60_000, minGap: 90_000, maxRows: 1500 };
const DAY = 864e5;

/** Качество игры самого игрока за матч; null, если игра статистику не прислала. */
const perfOf = (p: { kills: number; deaths: number; dmg: number; heal: number; taken: number; rounds: number }) => (p.rounds ? [p.kills, p.deaths, p.dmg, p.heal, p.taken, p.rounds] : null);
/** Раунды лога в матчи с точки зрения одного игрока. Тегов соперников и союзников на выходе нет. */
export function battlesOf(items: ApiBattle[], tag: string, now: number): Battle[] {
  return groupSets(items, tag, now).flatMap((s) => {
    const i = s.tags.indexOf(tag); if (i < 0) return [];
    const mineA = i < 3, side = (a: boolean) => s.players.slice(a ? 0 : 3, a ? 3 : 6).map((p) => p.id), w = mineA ? s.winsA : s.winsB, l = mineA ? s.winsB : s.winsA;
    return [{ t: s.time, map: s.mapId, rank: Math.round(s.ranks[i]), me: s.players[i].id, allies: side(mineA).filter((_, k) => k !== i % 3), foes: side(!mineA), won: w > l, w, l, perf: perfOf(s.players[i]), bans: s.bansA.length + s.bansB.length ? { us: mineA ? s.bansA : s.bansB, them: mineA ? s.bansB : s.bansA } : null }];
  });
}
export const hash = async (key: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bs-picks:' + key)))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const goodKey = (k: unknown): k is string => typeof k === 'string' && /^[0-9a-f]{32,64}$/.test(k);

export async function track(db: DB, tag: string, key: string, now: number): Promise<{ ok: boolean; owner: boolean; full?: boolean }> {
  const h = await hash(key), row = await db.prepare('SELECT key_hash FROM tracked WHERE tag = ?').bind(tag).first<{ key_hash: string }>();
  if (row) { await db.prepare('UPDATE tracked SET seen = ? WHERE tag = ?').bind(now, tag).run(); return { ok: true, owner: row.key_hash === h }; }
  const n = await db.prepare('SELECT COUNT(*) AS n FROM tracked').first<{ n: number }>();
  if ((n?.n ?? 0) >= LIMITS.accounts) return { ok: false, owner: false, full: true };
  await db.prepare('INSERT INTO tracked (tag, key_hash, added, seen, polled) VALUES (?, ?, ?, ?, 0)').bind(tag, h, now, now).run();
  return { ok: true, owner: true };
}
/** Удаляет аккаунт и всю его историю. Чужой ключ не подходит. */
export async function untrack(db: DB, tag: string, key: string): Promise<boolean> {
  const row = await db.prepare('SELECT key_hash FROM tracked WHERE tag = ?').bind(tag).first<{ key_hash: string }>();
  if (!row || row.key_hash !== (await hash(key))) return false;
  await db.batch([db.prepare('DELETE FROM battles WHERE tag = ?').bind(tag), db.prepare('DELETE FROM tracked WHERE tag = ?').bind(tag)]);
  return true;
}
export async function save(db: DB, tag: string, list: Battle[], now: number) {
  // один запрос на все бои; если аккаунт отключили во время опроса, ничего не записывается
  const rows = JSON.stringify(list.map((b) => ({ ...b, allies: b.allies.join(','), foes: b.foes.join(','), won: b.won ? 1 : 0 })));
  const col = (k: string) => `json_extract(value, '$.${k}')`;
  await db.batch([
    db.prepare(`INSERT INTO battles (tag, t, map, rank, me, allies, foes, won, w, l, perf, bans) SELECT ?, ${['t', 'map', 'rank', 'me', 'allies', 'foes', 'won', 'w', 'l', 'perf', 'bans'].map(col).join(', ')} FROM json_each(?) WHERE EXISTS (SELECT 1 FROM tracked WHERE tag = ?) ON CONFLICT (tag, t) DO UPDATE SET perf = COALESCE(battles.perf, excluded.perf), bans = COALESCE(battles.bans, excluded.bans) WHERE (battles.perf IS NULL AND excluded.perf IS NOT NULL) OR (battles.bans IS NULL AND excluded.bans IS NOT NULL)`).bind(tag, rows, tag),
    db.prepare('UPDATE tracked SET polled = ? WHERE tag = ?').bind(now, tag),
  ]);
}
export async function load(db: DB, tag: string): Promise<Battle[]> {
  const { results } = await db.prepare('SELECT t, map, rank, me, allies, foes, won, w, l, perf, bans FROM battles WHERE tag = ? ORDER BY t DESC LIMIT ?').bind(tag, LIMITS.maxRows).all<{ t: number; map: number; rank: number; me: number; allies: string; foes: string; won: number; w: number; l: number; perf: string | null; bans: string | null }>();
  const nums = (s: string) => s.split(',').filter(Boolean).map(Number);
  return results.map((r) => ({ ...r, allies: nums(r.allies), foes: nums(r.foes), won: !!r.won, perf: r.perf ? (JSON.parse(r.perf) as number[]) : null, bans: r.bans ? (JSON.parse(r.bans) as NonNullable<Battle['bans']>) : null }));
}
export type Fetcher = (path: string) => Promise<{ status: number; body: unknown }>;
/** Опрос одного аккаунта; не чаще раза в полторы минуты. */
export async function poll(db: DB, get: Fetcher, tag: string, now: number): Promise<'ok' | 'fresh' | 'fail' | 'none'> {
  const row = await db.prepare('SELECT polled FROM tracked WHERE tag = ?').bind(tag).first<{ polled: number }>();
  if (!row) return 'none';
  if (now - row.polled < LIMITS.minGap) return 'fresh';
  return collect(db, get, tag, now);
}
async function collect(db: DB, get: Fetcher, tag: string, now: number): Promise<'ok' | 'fail'> {
  const r = await get(`/players/%23${tag}/battlelog`).catch(() => ({ status: 0, body: null }));
  const items = r.status === 200 ? (r.body as { items?: ApiBattle[] } | null)?.items : undefined;
  if (!Array.isArray(items)) { await db.prepare('UPDATE tracked SET polled = ? WHERE tag = ?').bind(now, tag).run(); return 'fail'; }
  await save(db, tag, battlesOf(items, '#' + tag, now), now);
  return 'ok';
}
/** Забытые аккаунты и старые бои удаляются раз в сутки. */
export async function sweep(db: DB, now: number) {
  const idle = now - LIMITS.idleDays * DAY;
  await db.batch([
    db.prepare('DELETE FROM battles WHERE tag IN (SELECT tag FROM tracked WHERE seen < ?)').bind(idle), db.prepare('DELETE FROM tracked WHERE seen < ?').bind(idle),
    db.prepare('DELETE FROM battles WHERE t < ?').bind(now - LIMITS.keepDays * DAY),
  ]);
}
/** По расписанию каждые 5 минут: опрашивает тех, кого не спрашивали 18 минут, начиная с самых давних. */
export async function cron(db: DB, get: Fetcher, now: number): Promise<number> {
  const at = new Date(now);
  if (at.getUTCHours() === 3 && at.getUTCMinutes() < 5) await sweep(db, now);
  const { results } = await db.prepare('SELECT tag FROM tracked WHERE polled < ? AND seen >= ? ORDER BY polled LIMIT ?').bind(now - LIMITS.gap, now - LIMITS.idleDays * DAY, LIMITS.perCron).all<{ tag: string }>();
  let n = 0; for (const { tag } of results) if ((await collect(db, get, tag, now)) === 'ok') n++;
  return n;
}
