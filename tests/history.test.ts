import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { handle, type Env } from '../worker/index.ts';
import { battlesOf, cron, LIMITS, sweep, load, poll, save, track, untrack, type DB, type Fetcher, type Stmt } from '../worker/history.ts';
import type { ApiBattle } from '../collector/sets.ts';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

/** Настоящий SQL в памяти с интерфейсом D1. */
function d1(): DB {
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync('worker/schema.sql', 'utf8'));
  const mk = (sql: string, v: any[] = []): Stmt => ({ bind: (...x) => mk(sql, x), run: async () => db.prepare(sql).run(...v), first: async <T,>() => (db.prepare(sql).get(...v) as T) ?? null, all: async <T,>() => ({ results: db.prepare(sql).all(...v) as T[] }) });
  return { prepare: (s) => mk(s), batch: async (a) => { for (const s of a) await s.run(); } };
}
const NOW = Date.UTC(2026, 10, 30, 12), K1 = 'a'.repeat(32), K2 = 'b'.repeat(32), T = ['#2PP', '#B', '#C', '#D', '#E', '#F'];
const at = (m: number) => new Date(NOW - m * 60000).toISOString().replace(/[-:]/g, '');
const battle = (m: number, result: string, br = [1, 2, 3, 4, 5, 6], o: { type?: string; rank?: number; flip?: boolean } = {}): ApiBattle => { const p = T.map((tag, i) => ({ tag, brawler: { id: 16000000 + br[i], name: 'X', power: 11, trophies: o.rank ?? 15 } })), teams = [p.slice(0, 3), p.slice(3)]; return { battleTime: at(m), event: { id: 15000011, mode: 'gemGrab', map: 'Undermine' }, battle: { mode: 'gemGrab', type: o.type ?? 'soloRanked', result, teams: o.flip ? teams.reverse() : teams } }; };
const LOG = [battle(60, 'victory'), battle(63, 'defeat'), battle(66, 'victory'), battle(200, 'defeat', [7, 2, 3, 4, 5, 6]), battle(203, 'defeat', [7, 2, 3, 4, 5, 6]), battle(900, 'victory', [1, 2, 3, 4, 5, 6], { type: 'ranked' })];
const get = (items: unknown = LOG, status = 200): Fetcher => async () => ({ status, body: { items } });

describe('лог игрока', () => {
  it('матч до двух побед — одна запись со своей стороны', () => { const b = battlesOf(LOG, '#2PP', NOW); expect(b).toHaveLength(2); expect(b[0]).toMatchObject({ me: 1, allies: [2, 3], foes: [4, 5, 6], won: true, w: 2, l: 1, map: 15000011, rank: 15 }); expect(b[1]).toMatchObject({ me: 7, won: false, w: 0, l: 2 }); });
  it('порядок команд в логе не важен', () => { const b = battlesOf([battle(60, 'victory', undefined, { flip: true }), battle(63, 'victory', undefined, { flip: true }), LOG[5]], '#2PP', NOW); expect(b[0]).toMatchObject({ me: 1, allies: [2, 3], foes: [4, 5, 6], won: true }); });
  it('теги других игроков никуда не попадают', () => expect(JSON.stringify(battlesOf(LOG, '#2PP', NOW))).not.toMatch(/#|"B"|"D"/));
});
describe('качество игры', () => {
  const st = (k: number) => ({ kills: k, deaths: 2, damageDealt: 30000 + k, healing: 10, damageTaken: 20000 }), rich = (): ApiBattle[] => LOG.map((b, n) => ({ ...b, battle: { ...b.battle, teams: b.battle.teams!.map((t, q) => t.map((p, i) => ({ ...p, stats: st(q * 3 + i + n), bannedBrawler: { id: 16000000 + 20 + q * 3 + i } }))) } }));
  it('суммируются раунды и только свои числа, баны по сторонам', () => { const b = battlesOf(rich(), '#2PP', NOW); expect(b[0].perf).toEqual([0 + 1 + 2, 6, 90003, 30, 60000, 3]); expect(b[0].bans).toEqual({ us: [20, 21, 22], them: [23, 24, 25] }); expect(JSON.stringify(b)).not.toMatch(/#/); });
  it('сторона не зависит от порядка тегов и команд', () => { const b = battlesOf(rich(), '#E', NOW); expect(b[0].perf![0]).toBe(4 + 5 + 6); expect(b[0].bans).toEqual({ us: [23, 24, 25], them: [20, 21, 22] }); });
  it('без статистики в логе ничего не выдумывает', () => { const b = battlesOf(LOG, '#2PP', NOW); expect(b[0].perf).toBe(null); expect(b[0].bans).toBe(null); });
  it('дописывает старым матчам, но записанное не портит и дублей не даёт', async () => {
    const db = d1(); await track(db, '2PP', K1, NOW); await save(db, '2PP', battlesOf(LOG, '#2PP', NOW), NOW); expect((await load(db, '2PP'))[0].perf).toBe(null);
    const r = battlesOf(rich(), '#2PP', NOW); await save(db, '2PP', r, NOW); let b = await load(db, '2PP'); expect(b).toHaveLength(2); expect(b[0]).toEqual(r[0]);
    await save(db, '2PP', battlesOf(LOG, '#2PP', NOW), NOW); await save(db, '2PP', r.map((x) => ({ ...x, perf: [9, 9, 9, 9, 9, 9], won: !x.won })), NOW); b = await load(db, '2PP'); expect(b[0]).toEqual(r[0]);
  });
  it('старая база после миграции принимает и старый, и новый формат', async () => {
    const raw = new DatabaseSync(':memory:'); raw.exec(readFileSync('worker/schema.sql', 'utf8').replace(', perf TEXT, bans TEXT', ''));
    raw.exec("INSERT INTO battles VALUES ('2PP',1,1,1,1,'2,3','4,5,6',1,2,0)"); for (const l of readFileSync('worker/migrate-1.sql', 'utf8').split(';').filter((x) => x.trim())) raw.exec(l);
    raw.exec("INSERT OR IGNORE INTO battles (tag,t,map,rank,me,allies,foes,won,w,l) VALUES ('2PP',2,1,1,1,'2,3','4,5,6',1,2,0)");
    expect(raw.prepare('SELECT perf, bans FROM battles').all()).toHaveLength(2);
  });
});
describe('база', () => {
  let db: DB; beforeEach(() => { db = d1(); });
  it('повторный опрос не даёт дублей', async () => { await track(db, '2PP', K1, NOW); expect(await poll(db, get(), '2PP', NOW)).toBe('ok'); expect(await poll(db, get(), '2PP', NOW + 1000)).toBe('fresh'); expect(await poll(db, get(), '2PP', NOW + 2 * LIMITS.minGap)).toBe('ok'); expect(await load(db, '2PP')).toHaveLength(2); });
  it('неподключённого не опрашивает и не хранит', async () => { const f = vi.fn(get()); expect(await poll(db, f, '8QQ', NOW)).toBe('none'); expect(f).not.toHaveBeenCalled(); });
  it('сбой API не стирает историю и не вызывает шквал запросов', async () => { await track(db, '2PP', K1, NOW); await poll(db, get(), '2PP', NOW); const t = NOW + 2 * LIMITS.minGap; for (const g of [get([], 500), get('x'), (async () => { throw new Error('сеть'); }) as Fetcher]) expect(['fail', 'fresh']).toContain(await poll(db, g, '2PP', t)); expect(await load(db, '2PP')).toHaveLength(2); });
  it('чужой ключ не удаляет, свой удаляет всё', async () => { expect(await track(db, '2PP', K1, NOW)).toEqual({ ok: true, owner: true }); await poll(db, get(), '2PP', NOW); expect(await track(db, '2PP', K2, NOW)).toMatchObject({ ok: true, owner: false }); expect(await untrack(db, '2PP', K2)).toBe(false); expect(await load(db, '2PP')).toHaveLength(2); expect(await untrack(db, '2PP', K1)).toBe(true); expect(await load(db, '2PP')).toHaveLength(0); });
  it('ключ хранится только хешем', async () => { await track(db, '2PP', K1, NOW); const r = await db.prepare('SELECT * FROM tracked').first<object>(); expect(JSON.stringify(r)).not.toContain(K1); });
  it('лимит аккаунтов', async () => { for (let i = 0; i < LIMITS.accounts; i++) await track(db, 'T' + i, K1, NOW); expect(await track(db, 'NEW', K1, NOW)).toMatchObject({ ok: false, full: true }); expect(await track(db, 'T5', K1, NOW)).toMatchObject({ ok: true }); });
  it('расписание: забытых и старое чистит, забытых не опрашивает', async () => {
    await track(db, 'OLD', K1, NOW - 40 * 864e5); await save(db, 'OLD', battlesOf(LOG, '#2PP', NOW), 0); await track(db, '2PP', K1, NOW); await save(db, '2PP', [{ ...battlesOf(LOG, '#2PP', NOW)[0], t: NOW - 130 * 864e5 }], 0);
    const f = vi.fn(get()); expect(await cron(db, f, NOW)).toBe(1); expect(f).toHaveBeenCalledTimes(1);
    await sweep(db, NOW); expect(await load(db, 'OLD')).toHaveLength(0); const b = await load(db, '2PP'); expect(b).toHaveLength(2); expect(b.every((x) => x.t > NOW - 120 * 864e5)).toBe(true);
    expect((await db.prepare('SELECT COUNT(*) AS n FROM tracked').first<{ n: number }>())?.n).toBe(1);
  });
  it('расписание: недавно опрошенных не трогает, за раз не больше лимита, очередь доходит до всех', async () => {
    for (let i = 0; i < 40; i++) await track(db, 'T' + i, K1, NOW);
    const seen = new Set<string>(), f: Fetcher = async (p) => { seen.add(p); return { status: 200, body: { items: [] } }; };
    const gap = 5 * 60_000; expect(await cron(db, f, NOW)).toBe(LIMITS.perCron); await cron(db, f, NOW + gap); await cron(db, f, NOW + 2 * gap); expect(seen.size).toBe(40);
    expect(await cron(db, f, NOW + 2 * gap)).toBe(0);
  });
  it('укладывается в 50 запросов к базе за запуск', async () => {
    for (let i = 0; i < 100; i++) await track(db, 'T' + i, K1, NOW);
    let n = 0; const count: DB = { prepare: (s) => db.prepare(s), batch: async (a) => { n += a.length; return db.batch(a); } };
    await cron(count, get(), NOW); await sweep(count, NOW); expect(n).toBeLessThanOrEqual(40);
  });
  it('отключили во время опроса: бои не появляются заново', async () => {
    await track(db, '2PP', K1, NOW); const f: Fetcher = async () => { await untrack(db, '2PP', K1); return { status: 200, body: { items: LOG } }; };
    await poll(db, f, '2PP', NOW); expect(await load(db, '2PP')).toHaveLength(0);
  });
  it('одинаковое время у двух игроков не мешает друг другу', async () => { const b = battlesOf(LOG, '#2PP', NOW); await track(db, 'A', K1, NOW); await track(db, 'B', K2, NOW); await save(db, 'A', b, NOW); await save(db, 'B', b, NOW); expect(await load(db, 'A')).toHaveLength(2); expect(await load(db, 'B')).toHaveLength(2); });
});
describe('адреса истории', () => {
  const SITE = 'https://ctyzc.github.io', env = (db?: DB): Env => ({ BS_API_KEY: 'k', ORIGINS: SITE, DB: db }), req = (p: string, method = 'GET', key?: string, origin = SITE) => new Request('https://w.dev' + p, { method, headers: { Origin: origin, ...(key ? { 'X-Key': key } : {}) } });
  afterEach(() => vi.unstubAllGlobals());
  it('подключить, получить, удалить', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ items: LOG }))); const e = env(d1());
    expect((await handle(req('/stats/2PP'), e)).status).toBe(404); expect(await (await handle(req('/track/2PP', 'PUT', K1), e)).json()).toEqual({ ok: true, owner: true });
    const s = await handle(req('/stats/2PP'), e); expect(s.headers.get('Cache-Control')).toBe('no-store'); expect(((await s.json()) as { battles: unknown[] }).battles).toHaveLength(2);
    expect((await handle(req('/track/2PP', 'DELETE', K2), e)).status).toBe(403); expect((await handle(req('/track/2PP', 'DELETE', K1), e)).status).toBe(200); expect((await handle(req('/stats/2PP'), e)).status).toBe(404);
  });
  it('без базы, с плохим ключом, с чужого сайта, с плохим тегом', async () => { expect((await handle(req('/stats/2PP'), env())).status).toBe(503); for (const k of [undefined, 'x', 'A'.repeat(32), "' OR 1=1 --"]) expect((await handle(req('/track/2PP', 'PUT', k), env(d1()))).status).toBe(400); expect((await handle(req('/track/2PP', 'PUT', K1, 'https://evil.com'), env(d1()))).status).toBe(403); expect((await handle(req("/stats/2P'--"), env(d1()))).status).toBe(400); });
  it('предзапрос браузера: нашему сайту можно, чужому нет', async () => { const a = await handle(req('/track/2PP', 'OPTIONS'), env(d1())); expect(a.status).toBe(204); expect(a.headers.get('Access-Control-Allow-Methods')).toContain('DELETE'); const b = await handle(req('/track/2PP', 'OPTIONS', undefined, 'https://evil.com'), env(d1())); expect(b.status).toBe(403); expect(b.headers.get('Access-Control-Allow-Origin')).toBe(null); });
  it('ошибка базы не раскрывает подробностей', async () => { const bad = { prepare: () => { throw new Error('секрет SQL'); }, batch: async () => {} } as unknown as DB; const r = await handle(req('/stats/2PP'), env(bad)); expect(r.status).toBe(500); expect(await r.text()).not.toContain('SQL'); });
});
