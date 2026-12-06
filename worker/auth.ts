// Вход через Google: проверка подписанного подтверждения и сессии сайта. Секретов нет: только открытый идентификатор клиента.
import { cleanData, EMPTY, MAX_BYTES, type AccountData } from '../engine/account-data.ts';
import type { DB } from './history.ts';

export interface Jwk { kid: string; kty: string; n: string; e: string; alg?: string }
export type KeySource = () => Promise<Jwk[]>;
const ISS = new Set(['accounts.google.com', 'https://accounts.google.com']);
/** Сессия живёт, пока ею пользуются: после полугода тишины забывается. */
export const SESSION_IDLE = 180 * 864e5;
const SKEW = 5 * 60_000;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const json = (s: string): Record<string, unknown> | null => { try { const v: unknown = JSON.parse(new TextDecoder().decode(b64url(s))); return v && typeof v === 'object' ? (v as Record<string, unknown>) : null; } catch { return null; } };

/** sub пользователя Google, если подтверждение настоящее, свежее и выписано нашему сайту; иначе null. */
export async function verifyGoogle(token: unknown, clientId: string, keys: KeySource, now: number): Promise<string | null> {
  if (typeof token !== 'string' || token.length > 4096 || !clientId) return null;
  const part = token.split('.'); if (part.length !== 3) return null;
  const h = json(part[0]), p = json(part[1]);
  if (!h || !p || h.alg !== 'RS256' || typeof h.kid !== 'string') return null;
  const jwk = (await keys()).find((k) => k.kid === h.kid && k.kty === 'RSA'); if (!jwk) return null;
  let ok = false;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(part[2]), new TextEncoder().encode(part[0] + '.' + part[1]));
  } catch { return null; }
  if (!ok) return null;
  const exp = Number(p.exp) * 1000, iat = Number(p.iat) * 1000;
  if (!ISS.has(String(p.iss)) || p.aud !== clientId || !(exp > now) || !(iat <= now + SKEW) || typeof p.sub !== 'string' || !/^\d{1,40}$/.test(p.sub)) return null;
  return p.sub;
}

/** Ключи Google, с кешем на столько, сколько разрешает сам Google. */
let cached: { keys: Jwk[]; until: number } | null = null;
export const googleKeys: KeySource = async () => {
  if (cached && cached.until > Date.now()) return cached.keys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('ключи Google недоступны');
  const age = Number(/max-age=(\d+)/.exec(r.headers.get('Cache-Control') ?? '')?.[1] ?? 3600);
  cached = { keys: ((await r.json()) as { keys: Jwk[] }).keys, until: Date.now() + Math.min(age, 86400) * 1000 };
  return cached.keys;
};

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
/** В базе не сам номер Google, а его хеш: из базы не узнать, чей это аккаунт. */
export const userId = (sub: string) => sha('bs-picks:google:' + sub);
const tokenHash = (t: string) => sha('bs-picks:session:' + t);
export const goodToken = (t: unknown): t is string => typeof t === 'string' && /^[0-9a-f]{64}$/.test(t);

/** Вход: заводит пользователя при первом входе и выдаёт новую сессию. */
export async function login(db: DB, sub: string, now: number): Promise<{ token: string; data: AccountData }> {
  const id = await userId(sub), token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([
    db.prepare('INSERT INTO users (id, data, created, seen) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET seen = excluded.seen').bind(id, JSON.stringify(EMPTY), now, now),
    db.prepare('INSERT INTO sessions (token_hash, user, created, seen) VALUES (?, ?, ?, ?)').bind(await tokenHash(token), id, now, now),
  ]);
  return { token, data: await read(db, id) };
}
/** Чей это токен; продлевает сессию. null — нет такой или истекла. */
export async function whoami(db: DB, token: unknown, now: number): Promise<string | null> {
  if (!goodToken(token)) return null;
  const h = await tokenHash(token), s = await db.prepare('SELECT user, seen FROM sessions WHERE token_hash = ?').bind(h).first<{ user: string; seen: number }>();
  if (!s || now - s.seen > SESSION_IDLE) return null;
  if (now - s.seen > 3600e3) await db.batch([db.prepare('UPDATE sessions SET seen = ? WHERE token_hash = ?').bind(now, h), db.prepare('UPDATE users SET seen = ? WHERE id = ?').bind(now, s.user)]);
  return s.user;
}
export async function read(db: DB, id: string): Promise<AccountData> {
  const r = await db.prepare('SELECT data FROM users WHERE id = ?').bind(id).first<{ data: string }>();
  try { return cleanData(r ? JSON.parse(r.data) : null); } catch { return { ...EMPTY }; }
}
export async function write(db: DB, id: string, raw: string, now: number): Promise<AccountData | null> {
  if (raw.length > MAX_BYTES) return null;
  let v: unknown; try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const d = cleanData(v); d.t = d.t || now;
  await db.prepare('UPDATE users SET data = ?, seen = ? WHERE id = ?').bind(JSON.stringify(d), now, id).run();
  return d;
}
export async function logout(db: DB, token: string) { await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await tokenHash(token)).run(); }
/** «Удалить мои данные»: пользователь и все его сессии на всех устройствах. */
export async function erase(db: DB, id: string) { await db.batch([db.prepare('DELETE FROM sessions WHERE user = ?').bind(id), db.prepare('DELETE FROM users WHERE id = ?').bind(id)]); }
/** Раз в сутки по расписанию: старые сессии. */
export async function sweepSessions(db: DB, now: number) { await db.prepare('DELETE FROM sessions WHERE seen < ?').bind(now - SESSION_IDLE).run(); }
