// Прокси профиля игрока. Ключ API живёт только в секрете BS_API_KEY и наружу не уходит.
import { cron, goodKey, load, poll, track, untrack, type DB, type Fetcher } from './history.ts';
import { erase, googleKeys, login, logout, read, sweepSessions, verifyGoogle, whoami, write, type KeySource } from './auth.ts';
export interface Env { DB?: DB; BS_API_KEY: string; BS_API_BASE?: string; ORIGINS: string; GOOGLE_CLIENT_ID?: string; RL?: { limit(o: { key: string }): Promise<{ success: boolean }> } }
const TAG = /^[0289PYLQGRJCUV]{3,12}$/;
const TTL = 300;

const origins = (env: Env) => env.ORIGINS.split(',').map((s) => s.trim());
function head(req: Request, env: Env, extra: Record<string, string> = {}) {
  const o = req.headers.get('Origin') ?? '';
  return { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...(origins(env).includes(o) ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, X-Key, Authorization', 'Access-Control-Max-Age': '86400' } : {}), ...extra };
}
const fail = (req: Request, env: Env, status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: head(req, env, { 'Cache-Control': 'no-store' }) });

/** Только то, что нужно сайту. */
export function slim(p: Record<string, any>) {
  const ids = (a: { id: number }[] | undefined) => (a ?? []).map(({ id }) => ({ id }));
  return { tag: p.tag, name: p.name, icon: typeof p.icon?.id === 'number' ? p.icon.id : undefined, trophies: p.trophies, rankedRank: p.rankedRank, rankedElo: p.rankedElo, rankedRankName: p.rankedRankName,
    brawlers: (p.brawlers ?? []).map((b: Record<string, any>) => ({ id: b.id, name: b.name, power: b.power, trophies: b.trophies, highestTrophies: b.highestTrophies, prestigeLevel: b.prestigeLevel,
      gadgets: ids(b.gadgets), starPowers: ids(b.starPowers), gears: ids(b.gears), hyperCharges: ids(b.hyperCharges), buffies: b.buffies })) };
}
const fetcher = (env: Env): Fetcher => async (path) => {
  const r = await fetch((env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1') + path, { headers: { Authorization: `Bearer ${env.BS_API_KEY}` }, signal: AbortSignal.timeout(8000) });
  return { status: r.status, body: r.ok ? await r.json() : (await r.body?.cancel(), null) };
};
async function history(req: Request, env: Env, kind: string, tag: string): Promise<Response> {
  const ok = (o: unknown) => new Response(JSON.stringify(o), { headers: head(req, env, { 'Cache-Control': 'no-store' }) });
  if (!env.DB) return fail(req, env, 503, 'история выключена');
  if (env.RL && !(await env.RL.limit({ key: 'h' + (req.headers.get('CF-Connecting-IP') ?? 'x') })).success) return fail(req, env, 429, 'слишком часто');
  try {
    if (kind === 'stats') { const state = await poll(env.DB, fetcher(env), tag, Date.now()); return state === 'none' ? fail(req, env, 404, 'аккаунт не подключён') : ok({ battles: await load(env.DB, tag) }); }
    const key = req.headers.get('X-Key');
    if (!goodKey(key)) return fail(req, env, 400, 'неверный ключ');
    if (req.method === 'DELETE') return (await untrack(env.DB, tag, key)) ? ok({ ok: true }) : fail(req, env, 403, 'история заведена не из этого браузера');
    const r = await track(env.DB, tag, key, Date.now());
    return r.ok ? ok(r) : fail(req, env, 507, 'мест больше нет');
  } catch { return fail(req, env, 500, 'ошибка базы'); }
}
/** Аккаунт сайта: вход через Google, настройки, выход, удаление. */
async function account(req: Request, env: Env, path: string, keys: KeySource): Promise<Response> {
  const allowed: Record<string, string[]> = { '/auth/google': ['POST'], '/me': ['GET', 'PUT', 'DELETE'], '/logout': ['POST'] };
  if (![...allowed[path], 'OPTIONS'].includes(req.method)) return fail(req, env, 405, 'такой метод не поддерживается');
  if (!origins(env).includes(req.headers.get('Origin') ?? '')) return fail(req, env, 403, 'чужой сайт');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head(req, env) });
  if (!env.DB || !env.GOOGLE_CLIENT_ID) return fail(req, env, 503, 'вход выключен');
  const ok = (o: unknown) => new Response(JSON.stringify(o), { headers: head(req, env, { 'Cache-Control': 'no-store' }) });
  const body = async () => { const t = await req.text(); return t.length > 40_000 ? null : t; };
  const now = Date.now(), db = env.DB;
  try {
    if (path === '/auth/google') {
      if (env.RL && !(await env.RL.limit({ key: 'a' + (req.headers.get('CF-Connecting-IP') ?? 'x') })).success) return fail(req, env, 429, 'слишком часто');
      const t = await body(); let cred: unknown = null; try { cred = t ? (JSON.parse(t) as { credential?: unknown }).credential : null; } catch { /* не JSON */ }
      const sub = await verifyGoogle(cred, env.GOOGLE_CLIENT_ID, keys, now);
      return sub ? ok(await login(db, sub, now)) : fail(req, env, 401, 'вход не подтверждён');
    }
    const token = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') ?? '')?.[1] ?? null, id = await whoami(db, token, now);
    if (!id || !token) return fail(req, env, 401, 'нужно войти');
    if (path === '/logout') { await logout(db, token); return ok({ ok: true }); }
    if (req.method === 'GET') return ok({ data: await read(db, id) });
    if (req.method === 'PUT') { const t = await body(), d = t === null ? null : await write(db, id, t, now); return d ? ok({ data: d }) : fail(req, env, 400, 'неверные данные'); }
    // удаление: история боёв этого тега, если ключ от неё хранится в аккаунте, затем сам аккаунт
    const d = await read(db, id);
    if (d.tag && d.key) await untrack(db, d.tag.slice(1), d.key);
    await erase(db, id); return ok({ ok: true });
  } catch { return fail(req, env, 500, 'ошибка базы'); }
}
export async function handle(req: Request, env: Env, cache?: Cache, keys: KeySource = googleKeys): Promise<Response> {
  const u = new URL(req.url);
  if (/^\/(auth\/google|me|logout)$/.test(u.pathname)) return account(req, env, u.pathname, keys);
  const m = /^\/(player|stats|track)\/([^/]+)$/.exec(u.pathname), kind = m?.[1];
  if (!m) return fail(req, env, 404, 'нет такого адреса');
  if (!['GET', ...(kind === 'track' ? ['PUT', 'DELETE'] : []), 'OPTIONS'].includes(req.method) || (kind === 'track' && req.method === 'GET')) return fail(req, env, 405, 'такой метод не поддерживается');
  if (!origins(env).includes(req.headers.get('Origin') ?? '')) return fail(req, env, 403, 'чужой сайт');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head(req, env) });
  const tag = m[2].toUpperCase();
  if (!TAG.test(tag)) return fail(req, env, 400, 'неверный тег');
  if (kind !== 'player') return history(req, env, kind!, tag);
  const key = new Request(`https://cache.local/player/${tag}`);
  const hit = await cache?.match(key);
  if (hit) return new Response(await hit.text(), { status: 200, headers: head(req, env) });
  if (env.RL && !(await env.RL.limit({ key: req.headers.get('CF-Connecting-IP') ?? 'x' })).success) return fail(req, env, 429, 'слишком часто');
  let r: Response;
  try { r = await fetch(`${env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1'}/players/%23${tag}`, { headers: { Authorization: `Bearer ${env.BS_API_KEY}` }, signal: AbortSignal.timeout(8000) }); }
  catch { return fail(req, env, 502, 'api недоступен'); }
  if (!r.ok) { await r.body?.cancel(); return r.status === 404 ? fail(req, env, 404, 'игрок не найден') : r.status === 429 ? fail(req, env, 429, 'api занят') : fail(req, env, 502, 'api недоступен'); }
  const body = JSON.stringify(slim((await r.json()) as Record<string, any>));
  await cache?.put(key, new Response(body, { headers: { 'Cache-Control': `max-age=${TTL}` } }));
  return new Response(body, { headers: head(req, env) });
}
export default {
  scheduled: async (_: unknown, env: Env) => { if (env.DB) { await cron(env.DB, fetcher(env), Date.now()); await sweepSessions(env.DB, Date.now()); } },
  fetch: (req: Request, env: Env) => handle(req, env, (globalThis as any).caches?.default as Cache | undefined) };
