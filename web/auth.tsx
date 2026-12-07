// Вход через Google и синхронизация настроек сайта с аккаунтом.
import { useEffect, useRef, useState } from 'preact/hooks';
import { cleanData, type AccountData } from '../engine/account-data.ts';
import type { Favs } from '../engine/favs.ts';
import type { Marks } from '../engine/marks.ts';
import { API, GOOGLE_CLIENT_ID } from './config.ts';
import { store } from './state.ts';
import { L } from '../engine/i18n.ts';

const KEY = 'bs-session';
const token = () => { const t = store.get<string>(KEY, ''); return /^[0-9a-f]{64}$/.test(t) ? t : null; };
async function call(path: string, method: string, body?: unknown): Promise<Response> {
  const t = token();
  return fetch(`${API}/${path}`, { method, headers: { ...(t ? { Authorization: 'Bearer ' + t } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
}
export type AuthState = 'off' | 'out' | 'busy' | 'in';
/** Что сейчас на этом устройстве, в том виде, в каком это уходит в аккаунт. */
export interface Local { tag: string | null; key: string | null; marks: Marks; favs: Favs; ui: 'ru' | 'en'; names: 'ru' | 'en'; trial: number[] | null }
export interface Auth { state: AuthState; error: string | null; signIn: (credential: string) => Promise<void>; signOut: () => Promise<void>; erase: () => Promise<boolean> }

/**
 * local: снимок здешних настроек; apply: положить данные аккаунта на это устройство.
 * При входе: если в аккаунте уже что-то сохранено, оно главнее; если пусто, туда уходит здешнее.
 */
export function useAuth(local: Local, apply: (d: AccountData) => Promise<void> | void): Auth {
  const [state, setState] = useState<AuthState>(!API || !GOOGLE_CLIENT_ID ? 'off' : token() ? 'busy' : 'out'), [error, setError] = useState<string | null>(null);
  const ready = useRef(false), last = useRef(''), snap = useRef(local); snap.current = local;
  const push = async () => {
    const body = JSON.stringify({ ...snap.current, t: Date.now() });
    if (body === last.current) return; last.current = body;
    try { const r = await call('me', 'PUT', JSON.parse(body)); if (r.status === 401) out(); } catch { last.current = ''; /* повторим при следующем изменении */ }
  };
  const out = () => { store.set(KEY, ''); ready.current = false; setState('out'); };
  const take = async (d: AccountData) => {
    if (d.t > 0) await apply(d); else await push();
    last.current = JSON.stringify({ ...snap.current }); ready.current = true; setState('in');
  };
  // при запуске: подтянуть то, что поменяли на других устройствах
  useEffect(() => {
    if (state !== 'busy' || !token()) return;
    call('me', 'GET').then(async (r) => { if (r.status === 401) return out(); if (!r.ok) { setError('net'); return setState('in'); } await take(cleanData(((await r.json()) as { data: unknown }).data)); }).catch(() => { setError('net'); setState('in'); ready.current = true; });
  }, []);
  // здешние изменения уходят в аккаунт не сразу, а когда человек перестал нажимать
  const sig = JSON.stringify(local);
  useEffect(() => { if (!ready.current || state !== 'in') return; const t = setTimeout(() => void push(), 1500); return () => clearTimeout(t); }, [sig, state]);
  return {
    state, error,
    signIn: async (credential) => {
      setState('busy'); setError(null);
      try {
        const r = await call('auth/google', 'POST', { credential });
        if (!r.ok) { setError(r.status === 401 ? 'denied' : 'net'); return setState('out'); }
        const j = (await r.json()) as { token: string; data: unknown }; store.set(KEY, j.token); await take(cleanData(j.data));
      } catch { setError('net'); setState('out'); }
    },
    signOut: async () => { try { await call('logout', 'POST'); } catch { /* сессия всё равно забывается здесь */ } out(); },
    erase: async () => { try { const r = await call('me', 'DELETE'); if (!r.ok) return false; } catch { return false; } out(); return true; },
  };
}

interface Gsi { accounts: { id: { initialize(o: object): void; renderButton(el: HTMLElement, o: object): void; disableAutoSelect(): void } } }
let gsi: Promise<Gsi> | null = null;
/** Скрипт Google грузится только на странице настроек и только когда нужна кнопка. */
function loadGsi(hl: string): Promise<Gsi> {
  return (gsi ??= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client?hl=' + hl; s.async = true;
    s.onload = () => ok((window as unknown as { google: Gsi }).google); s.onerror = () => { gsi = null; no(new Error('gsi')); };
    document.head.append(s);
  }));
}
export function GoogleButton({ onCredential, locale }: { onCredential: (c: string) => void; locale: string }) {
  const el = useRef<HTMLDivElement>(null), [fail, setFail] = useState(false), cb = useRef(onCredential); cb.current = onCredential;
  useEffect(() => {
    let live = true;
    loadGsi(locale).then((g) => {
      if (!live || !el.current) return;
      g.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r: { credential: string }) => cb.current(r.credential), ux_mode: 'popup', auto_select: false, use_fedcm_for_button: true });
      g.accounts.id.renderButton(el.current, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale, width: 280 });
    }).catch(() => live && setFail(true));
    return () => { live = false; };
  }, [locale]);
  return fail ? <p class="err" role="alert">{L('Кнопка Google не загрузилась: проверь интернет или блокировщик рекламы.', 'The Google button did not load: check your connection or ad blocker.')}</p> : <div ref={el} class="gbtn" />;
}
