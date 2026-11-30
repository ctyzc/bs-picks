// История боёв подключённого аккаунта: связь с сервером и то, что из неё помнит браузер.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { analyze, settle, type Battle, type Hist, type Result } from '../engine/personal.ts';
import type { Model } from '../engine/model.ts';
import { API } from './config.ts';
import { noDuels } from '../engine/duel.ts';
import { KNOW } from './data.ts';
import { store } from './state.ts';

/** Секрет этого браузера: по нему сервер понимает, кто вправе удалить историю. Сам секрет сервер не хранит. */
function key(): string {
  let k = store.get('bs-key', '');
  if (!/^[0-9a-f]{32}$/.test(k)) { k = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); store.set('bs-key', k); }
  return k;
}
const call = (path: string, method: string) => fetch(`${API}/${path}`, method === 'GET' ? {} : { method, headers: { 'X-Key': key() } });
export type Trouble = 'full' | 'off' | 'net' | 'foreign' | null;
export interface Stats {
  /** Включена ли история для текущего аккаунта. */
  on: boolean; owner: boolean; battles: Battle[]; all: Hist; hist: Hist | null; busy: boolean; trouble: Trouble;
  enable: (tag: string) => Promise<void>; disable: () => Promise<void>; refresh: () => Promise<void>;
  results: Result[]; setResults: (f: (r: Result[]) => Result[]) => void;
}
interface Saved { tag: string | null; owner: boolean; battles: Battle[] }
const NONE: Saved = { tag: null, owner: false, battles: [] };
const bad = (s: number): Trouble => (s === 507 ? 'full' : s === 503 || s === 500 ? 'off' : 'net');

export function useStats(model: Model | null, tag: string | null): Stats {
  const [s, set] = useState<Saved>(() => store.get<Saved>('bs-hist', NONE)), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState<Trouble>(null);
  const [results, setRes] = useState<Result[]>(() => store.get<Result[]>('bs-results', []));
  const cur = useRef(s); cur.current = s;
  const save = (n: Saved) => { cur.current = n; set(n); store.set('bs-hist', n); };
  const setResults = (f: (r: Result[]) => Result[]) => setRes((r) => { const n = f(r); if (n !== r) store.set('bs-results', n); return n; });
  // удаление, которое не дошло до сервера, повторяем при следующем запуске
  const forget = async (t: string): Promise<Trouble> => {
    const left = new Set(store.get<string[]>('bs-del', [])); left.add(t); store.set('bs-del', [...left]);
    try { const r = await call('track/' + t, 'DELETE'); if (r.ok || r.status === 403 || r.status === 404) { left.delete(t); store.set('bs-del', [...left]); } return r.ok || r.status === 404 ? null : r.status === 403 ? 'foreign' : bad(r.status); } catch { return 'net'; }
  };
  const read = async (t: string) => {
    const r = await call('stats/' + t, 'GET'); if (!r.ok) return setTrouble(bad(r.status));
    const { battles } = (await r.json()) as { battles: Battle[] };
    if (cur.current.tag === t) { save({ ...cur.current, battles }); setTrouble(null); setResults((x) => settle(x, battles)); }
  };
  const enable = async (full: string) => {
    const t = full.replace('#', ''); setBusy(true); setTrouble(null);
    if (cur.current.tag && cur.current.tag !== t) await forget(cur.current.tag);
    try {
      const del = store.get<string[]>('bs-del', []); if (del.includes(t)) store.set('bs-del', del.filter((x) => x !== t));
      const r = await call('track/' + t, 'PUT');
      if (!r.ok) setTrouble(bad(r.status));
      else { const { owner } = (await r.json()) as { owner: boolean }; save({ tag: t, owner, battles: cur.current.tag === t ? cur.current.battles : [] }); await read(t); }
    } catch { setTrouble('net'); }
    setBusy(false);
  };
  const disable = async () => { const t = cur.current.tag; save(NONE); setTrouble(null); if (t) setTrouble(await forget(t)); };
  const on = !!tag && s.tag === tag.replace('#', '');
  const refresh = async () => { if (cur.current.tag) try { await read(cur.current.tag); } catch { setTrouble('net'); } };
  useEffect(() => {
    if (!API) return;
    for (const t of store.get<string[]>('bs-del', [])) if (t !== cur.current.tag) void forget(t);
    // отметка визита: без визитов 30 дней сервер сам забывает аккаунт
    if (on) void enable(tag!);
  }, []);
  // окно сайта во время игры часто чем-то закрыто, поэтому ждём итог и в фоне: это не больше 22 запросов
  const waiting = on && results.some((r) => r.won === null && Date.now() - r.t < 45 * 60_000);
  useEffect(() => { if (!waiting) return; const i = setInterval(() => void refresh(), 120_000); return () => clearInterval(i); }, [waiting]);
  // отмеченный руками матч из ожидания выходит, но бой в логе всё равно нужен: там качество игры
  useEffect(() => { if (!on) return; const last = results.at(-1); if (!last || Date.now() - last.t > 45 * 60_000 || last.by !== 'me') return; const i = setTimeout(() => void refresh(), 120_000); return () => clearTimeout(i); }, [results, on]);
  const all = useMemo(() => (model ? analyze(model, on ? s.battles : [], { clsOf: (id) => KNOW.get(id)?.cls }) : { n: 0, wins: 0, level: 0, me: new Map(), foe: new Map(), ally: new Map(), map: new Map(), skill: new Map(), duel: noDuels() }), [model, s.battles, on]);
  return { on, owner: s.owner, battles: on ? s.battles : [], all, hist: all.n ? all : null, busy, trouble, enable, disable, refresh, results, setResults };
}
