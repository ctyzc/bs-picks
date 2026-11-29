// Прокси профиля игрока. Ключ API живёт только в секрете BS_API_KEY и наружу не уходит.
export interface Env { BS_API_KEY: string; BS_API_BASE?: string; ORIGINS: string; RL?: { limit(o: { key: string }): Promise<{ success: boolean }> } }
const TAG = /^[0289PYLQGRJCUV]{3,12}$/;
const TTL = 300;

const origins = (env: Env) => env.ORIGINS.split(',').map((s) => s.trim());
function head(req: Request, env: Env, extra: Record<string, string> = {}) {
  const o = req.headers.get('Origin') ?? '';
  return { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...(origins(env).includes(o) ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET' } : {}), ...extra };
}
const fail = (req: Request, env: Env, status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: head(req, env, { 'Cache-Control': 'no-store' }) });

/** Только то, что нужно сайту. */
export function slim(p: Record<string, any>) {
  const ids = (a: { id: number }[] | undefined) => (a ?? []).map(({ id }) => ({ id }));
  return { tag: p.tag, name: p.name, trophies: p.trophies, rankedRank: p.rankedRank, rankedElo: p.rankedElo, rankedRankName: p.rankedRankName,
    brawlers: (p.brawlers ?? []).map((b: Record<string, any>) => ({ id: b.id, name: b.name, power: b.power, trophies: b.trophies, highestTrophies: b.highestTrophies, prestigeLevel: b.prestigeLevel,
      gadgets: ids(b.gadgets), starPowers: ids(b.starPowers), gears: ids(b.gears), hyperCharges: ids(b.hyperCharges), buffies: b.buffies })) };
}
export async function handle(req: Request, env: Env, cache?: Cache): Promise<Response> {
  const u = new URL(req.url);
  if (req.method !== 'GET') return fail(req, env, 405, 'только GET');
  const m = /^\/player\/([^/]+)$/.exec(u.pathname);
  if (!m) return fail(req, env, 404, 'нет такого адреса');
  if (!origins(env).includes(req.headers.get('Origin') ?? '')) return fail(req, env, 403, 'чужой сайт');
  const tag = m[1].toUpperCase();
  if (!TAG.test(tag)) return fail(req, env, 400, 'неверный тег');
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
export default { fetch: (req: Request, env: Env) => handle(req, env, (globalThis as any).caches?.default as Cache | undefined) };
