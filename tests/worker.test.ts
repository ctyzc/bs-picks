import { afterEach, describe, expect, it, vi } from 'vitest';
import { handle, type Env } from '../worker/index.ts';
const SITE = 'https://ctyzc.github.io', KEY = 'секрет-не-показывать'.replace(/[^\x00-\x7f]/g, 'x');
const env = (o: Partial<Env> = {}): Env => ({ BS_API_KEY: KEY, ORIGINS: SITE, ...o });
const req = (path: string, origin: string | null = SITE, method = 'GET') => new Request('https://w.dev' + path, { method, headers: origin ? { Origin: origin } : {} });
const up = (status: number, body: unknown = {}) => { const f = vi.fn(async (..._: unknown[]) => new Response(JSON.stringify(body), { status })); vi.stubGlobal('fetch', f); return f; };
const P = { tag: '#2PP', name: 'Я', icon: { id: 28000123 }, trophies: 5, club: { tag: '#C' }, brawlers: [{ id: 16000000, name: 'SHELLY', power: 11, gadgets: [{ id: 1, name: 'A' }], starPowers: [], gears: [] }] };
afterEach(() => vi.unstubAllGlobals());
describe('worker', () => {
  it('отдаёт профиль, без лишнего и без ключа', async () => {
    const f = up(200, P), r = await handle(req('/player/2PP'), env()), t = await r.text();
    expect(r.status).toBe(200); expect(r.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    expect(t).not.toContain(KEY); expect(t).not.toContain('club'); expect([...r.headers.values()].join()).not.toContain(KEY);
    expect(f.mock.calls[0][0]).toContain('/players/%232PP'); expect(JSON.parse(t).icon).toBe(28000123);
  });
  it.each([['/player/abc!'], ['/player/..%2f..'], ['/player/AB'], ['/player/2PP0000000000000'], ['/player/OOO']])('плохой тег %s не уходит в API', async (p) => { const f = up(200, P), r = await handle(req(p), env()); expect(r.status).toBe(400); expect(f).not.toHaveBeenCalled(); });
  it('чужой сайт и запрос без сайта — отказ', async () => { const f = up(200, P); for (const o of ['https://evil.com', null, SITE + '.evil.com']) { const r = await handle(req('/player/2PP', o), env()); expect(r.status).toBe(403); expect(r.headers.get('Access-Control-Allow-Origin')).toBe(null); } expect(f).not.toHaveBeenCalled(); });
  it('404, 429 и сбои API', async () => { for (const [s, e] of [[404, 404], [429, 429], [403, 502], [500, 502]]) { up(s); expect((await handle(req('/player/2PP'), env())).status).toBe(e); } vi.stubGlobal('fetch', async () => { throw new Error('сеть ' + KEY); }); const r = await handle(req('/player/2PP'), env()); expect(r.status).toBe(502); expect(await r.text()).not.toContain(KEY); });
  it('ограничение частоты', async () => { const f = up(200, P); expect((await handle(req('/player/2PP'), env({ RL: { limit: async () => ({ success: false }) } }))).status).toBe(429); expect(f).not.toHaveBeenCalled(); });
  it('другие методы и адреса', async () => { up(200); expect((await handle(req('/player/2PP', SITE, 'POST'), env())).status).toBe(405); expect((await handle(req('/player/2PP', SITE, 'DELETE'), env())).status).toBe(405); expect((await handle(req('/'), env())).status).toBe(404); });
});
