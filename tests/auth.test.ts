import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { handle, type Env } from '../worker/index.ts';
import { verifyGoogle, type Jwk, type KeySource } from '../worker/auth.ts';
import { track, type DB, type Stmt } from '../worker/history.ts';
import { cleanData } from '../engine/account-data.ts';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

function d1(): { db: DB; raw: InstanceType<typeof DatabaseSync> } {
  const raw = new DatabaseSync(':memory:'); raw.exec(readFileSync('worker/schema.sql', 'utf8'));
  const mk = (sql: string, v: any[] = []): Stmt => ({ bind: (...x) => mk(sql, x), run: async () => raw.prepare(sql).run(...v), first: async <T,>() => (raw.prepare(sql).get(...v) as T) ?? null, all: async <T,>() => ({ results: raw.prepare(sql).all(...v) as T[] }) });
  return { raw, db: { prepare: (s) => mk(s), batch: async (a) => { for (const s of a) await s.run(); } } };
}
const SITE = 'https://ctyzc.github.io', CID = '123-abc.apps.googleusercontent.com';
const b64 = (b: Uint8Array | string) => Buffer.from(b).toString('base64url');
const pair = async () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const google = await pair(), stranger = await pair();
const pub = { ...(await crypto.subtle.exportKey('jwk', google.publicKey)), kid: 'k1' } as Jwk;
const keys: KeySource = async () => [pub];
async function jwt(claims: Record<string, unknown>, o: { key?: CryptoKey; kid?: string; alg?: string } = {}) {
  const h = b64(JSON.stringify({ alg: o.alg ?? 'RS256', kid: o.kid ?? 'k1', typ: 'JWT' })), p = b64(JSON.stringify(claims));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', o.key ?? google.privateKey, new TextEncoder().encode(h + '.' + p)));
  return `${h}.${p}.${b64(sig)}`;
}
const now = Date.now(), sec = Math.floor(now / 1000);
const good = (sub = '1234567890', more: Record<string, unknown> = {}) => jwt({ iss: 'https://accounts.google.com', aud: CID, sub, iat: sec - 10, exp: sec + 3600, email: 'x@y.z', name: 'Имя', ...more });

describe('подтверждение Google', () => {
  it('настоящее проходит, отдаёт только номер', async () => expect(await verifyGoogle(await good(), CID, keys, now)).toBe('1234567890'));
  it.each([
    ['чужая подпись', () => jwt({ iss: 'accounts.google.com', aud: CID, sub: '1', iat: sec, exp: sec + 60 }, { key: stranger.privateKey })],
    ['чужой сайт', () => good('1', { aud: 'other.apps.googleusercontent.com' })],
    ['не Google', () => good('1', { iss: 'https://evil.com' })],
    ['просрочено', () => good('1', { exp: sec - 1 })],
    ['из будущего', () => good('1', { iat: sec + 3600 })],
    ['неизвестный ключ', () => jwt({ iss: 'accounts.google.com', aud: CID, sub: '1', iat: sec, exp: sec + 60 }, { kid: 'k9' })],
    ['без подписи', async () => { const [h, p] = (await good()).split('.'); return `${b64(JSON.stringify({ alg: 'none', kid: 'k1' }))}.${p}.`; }],
    ['подменённое содержимое', async () => { const [h, , s] = (await good()).split('.'); return `${h}.${b64(JSON.stringify({ iss: 'accounts.google.com', aud: CID, sub: '999', iat: sec, exp: sec + 60 }))}.${s}`; }],
    ['мусор', async () => 'abc'],
  ])('%s — отказ', async (_, make) => expect(await verifyGoogle(await make(), CID, keys, now)).toBeNull());
});

describe('аккаунт сайта', () => {
  const setup = () => { const { db, raw } = d1(); const env: Env = { BS_API_KEY: 'k', ORIGINS: SITE, GOOGLE_CLIENT_ID: CID, DB: db }; return { env, raw, db }; };
  const call = (env: Env, path: string, method: string, o: { token?: string; body?: unknown; origin?: string | null } = {}) => handle(new Request('https://w.dev' + path, { method, body: o.body === undefined ? undefined : JSON.stringify(o.body), headers: { ...(o.origin === null ? {} : { Origin: o.origin ?? SITE }), ...(o.token ? { Authorization: 'Bearer ' + o.token } : {}) } }), env, undefined, keys);
  const signIn = async (env: Env, sub = '1234567890') => (await (await call(env, '/auth/google', 'POST', { body: { credential: await good(sub) } })).json()) as { token: string; data: unknown };

  it('вход, сохранение, чтение на другом устройстве', async () => {
    const { env, raw } = setup(), a = await signIn(env), b = await signIn(env);
    expect(a.token).toMatch(/^[0-9a-f]{64}$/); expect(a.token).not.toBe(b.token);
    const data = { tag: '#2PP', favs: { 15000011: [5] }, marks: { 3: 'my' }, ui: 'ru', names: 'en', key: 'a'.repeat(32), t: 5, junk: 'x'.repeat(100) };
    expect((await call(env, '/me', 'PUT', { token: a.token, body: data })).status).toBe(200);
    const got = (await (await call(env, '/me', 'GET', { token: b.token })).json()) as { data: Record<string, unknown> };
    expect(got.data).toEqual(cleanData(data)); expect(got.data).not.toHaveProperty('junk');
    // в базе ни почты, ни имени, ни номера Google, ни самого токена
    const dump = JSON.stringify([raw.prepare('SELECT * FROM users').all(), raw.prepare('SELECT * FROM sessions').all()]);
    for (const s of ['x@y.z', 'Имя', '1234567890', a.token]) expect(dump).not.toContain(s);
  });
  it('без входа, с чужим или выдуманным токеном — отказ, чужие данные не видны и не стираются', async () => {
    const { env } = setup(), a = await signIn(env, '111'), b = await signIn(env, '222');
    await call(env, '/me', 'PUT', { token: a.token, body: { tag: '#2PP' } });
    expect((await call(env, '/me', 'GET')).status).toBe(401);
    expect((await call(env, '/me', 'GET', { token: 'f'.repeat(64) })).status).toBe(401);
    expect((await call(env, '/me', 'DELETE', { token: 'f'.repeat(64) })).status).toBe(401);
    const bData = (await (await call(env, '/me', 'GET', { token: b.token })).json()) as { data: { tag: unknown } };
    expect(bData.data.tag).toBeNull();
    await call(env, '/me', 'DELETE', { token: b.token });
    expect(((await (await call(env, '/me', 'GET', { token: a.token })).json()) as { data: { tag: unknown } }).data.tag).toBe('#2PP');
  });
  it('поддельное подтверждение и чужой сайт не входят', async () => {
    const { env } = setup();
    const fake = await jwt({ iss: 'accounts.google.com', aud: CID, sub: '1', iat: sec, exp: sec + 60 }, { key: stranger.privateKey });
    expect((await call(env, '/auth/google', 'POST', { body: { credential: fake } })).status).toBe(401);
    expect((await call(env, '/auth/google', 'POST', { body: { credential: await good() }, origin: 'https://evil.com' })).status).toBe(403);
    expect((await call(env, '/auth/google', 'POST', { body: { credential: await good() }, origin: null })).status).toBe(403);
    expect((await call(env, '/auth/google', 'GET')).status).toBe(405);
  });
  it('выход закрывает только эту сессию; удаление стирает всё, включая историю боёв', async () => {
    const { env, db } = setup(), a = await signIn(env), b = await signIn(env), key = 'c'.repeat(32);
    await track(db, '2PP', key, now);
    await call(env, '/me', 'PUT', { token: a.token, body: { tag: '#2PP', key } });
    await call(env, '/logout', 'POST', { token: a.token });
    expect((await call(env, '/me', 'GET', { token: a.token })).status).toBe(401);
    expect((await call(env, '/me', 'GET', { token: b.token })).status).toBe(200);
    expect((await call(env, '/me', 'DELETE', { token: b.token })).status).toBe(200);
    expect((await call(env, '/me', 'GET', { token: b.token })).status).toBe(401);
    expect(await db.prepare('SELECT tag FROM tracked').first()).toBeNull();
    const again = await signIn(env); expect(cleanData(again.data).tag).toBeNull();
  });
  it('слишком большие и испорченные данные не сохраняются', async () => {
    const { env } = setup(), a = await signIn(env);
    expect((await call(env, '/me', 'PUT', { token: a.token, body: { tag: 'x'.repeat(50_000) } })).status).toBe(400);
    expect((await call(env, '/me', 'PUT', { token: a.token, body: 'не json' })).status).toBe(400);
  });
  it('без настройки входа сервер честно говорит, что вход выключен', async () => {
    const { env } = setup(); expect((await call({ ...env, GOOGLE_CLIENT_ID: undefined }, '/auth/google', 'POST', { body: {} })).status).toBe(503);
  });
});
