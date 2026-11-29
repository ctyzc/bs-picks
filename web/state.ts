import { useEffect, useReducer } from 'preact/hooks';
import type { Side } from '../engine/draft.ts';
import { ORDER } from '../engine/draft.ts';

export type League = 'mythic' | 'diamond' | 'low';
export type Slot = { kind: 'ban' | 'us' | 'them'; i: number };
export interface DraftState {
  map: number | null; league: League; first: Side; bansDone: boolean;
  bans: (number | null)[]; us: (number | null)[]; them: (number | null)[];
  me: number | null; target: Slot | null; past: string[];
}
export const empty = (o: Partial<DraftState> = {}): DraftState => ({ map: null, league: 'mythic', first: 'us', bansDone: false, bans: Array(6).fill(null), us: Array(3).fill(null), them: Array(3).fill(null), me: null, target: null, past: [], ...o });
export type Act =
  | { t: 'map'; id: number } | { t: 'league'; v: League } | { t: 'first'; v: Side } | { t: 'me'; i: number }
  | { t: 'put'; id: number } | { t: 'clear'; s: Slot } | { t: 'target'; s: Slot | null } | { t: 'bansDone' } | { t: 'undo' } | { t: 'reset' } | { t: 'newMap' } | { t: 'load'; s: DraftState };

/** Слот, куда попадёт следующий боец. */
export function nextSlot(s: DraftState): Slot | null {
  if (s.target) return s.target;
  if (!s.bansDone && s.league !== 'low') { const i = s.bans.indexOf(null); if (i >= 0) return { kind: 'ban', i }; }
  const u = s.us.filter((x) => x !== null).length, t = s.them.filter((x) => x !== null).length;
  if (s.league === 'mythic') {
    let a = 0, b = 0;
    for (const side of ORDER(s.first)) { if (side === 'us') { if (++a > u) return { kind: 'us', i: s.us.indexOf(null) }; } else if (++b > t) return { kind: 'them', i: s.them.indexOf(null) }; }
    return null;
  }
  if (u < 3) return { kind: 'us', i: s.us.indexOf(null) };
  return t < 3 ? { kind: 'them', i: s.them.indexOf(null) } : null;
}
export const taken = (s: DraftState) => [...s.bans, ...s.us, ...s.them].filter((x): x is number => x !== null);
const at = (s: DraftState, k: Slot['kind']) => (k === 'ban' ? s.bans : k === 'us' ? s.us : s.them);
function write(s: DraftState, slot: Slot, v: number | null): DraftState {
  const a = [...at(s, slot.kind)]; a[slot.i] = v;
  return { ...s, [slot.kind === 'ban' ? 'bans' : slot.kind]: a };
}
const snap = ({ past: _, target: __, ...s }: DraftState) => JSON.stringify(s);
const push = (s: DraftState) => [...s.past.slice(-30), snap(s)];
export function reduce(s: DraftState, a: Act): DraftState {
  switch (a.t) {
    case 'map': return { ...s, map: a.id, past: push(s) };
    case 'league': return { ...s, league: a.v };
    case 'first': return { ...s, first: a.v };
    case 'me': return { ...s, me: s.me === a.i ? null : a.i };
    case 'put': {
      const slot = nextSlot(s);
      if (!slot || taken(s).includes(a.id)) return s;
      const n = { ...write(s, slot, a.id), target: null, past: push(s) };
      return n.bans.every((x) => x !== null) ? { ...n, bansDone: true } : n;
    }
    case 'clear': return { ...write(s, a.s, null), target: a.s, past: push(s) };
    case 'target': return { ...s, target: a.s };
    case 'bansDone': return { ...s, bansDone: true, target: null, past: push(s) };
    case 'undo': { const p = s.past.at(-1); return p ? { ...JSON.parse(p), target: null, past: s.past.slice(0, -1) } : s; }
    case 'reset': return empty({ map: s.map, league: s.league, first: s.first, me: s.me, past: push(s) });
    case 'newMap': return empty({ league: s.league, first: s.first, me: s.me, past: push(s) });
    case 'load': return a.s;
  }
}
const pack = (s: DraftState) => [s.map ?? 0, s.league[0], s.first[0], s.bansDone ? 1 : 0, ...[s.bans, s.us, s.them].map((a) => a.map((x) => x ?? '').join('-')), s.me ?? ''].join('.');
export function unpack(h: string): DraftState | null {
  const p = h.split('.'); if (p.length !== 8 || !/^\d+$/.test(p[0])) return null;
  const list = (t: string, n: number) => { const a = t.split('-').map((x) => (/^\d{1,3}$/.test(x) ? +x : null)); return Array.from({ length: n }, (_, i) => a[i] ?? null); };
  const s = empty({ map: +p[0] || null, league: p[1] === 'd' ? 'diamond' : p[1] === 'l' ? 'low' : 'mythic', first: p[2] === 't' ? 'them' : 'us', bansDone: p[3] === '1', bans: list(p[4], 6), us: list(p[5], 3), them: list(p[6], 3), me: /^[012]$/.test(p[7]) ? +p[7] : null });
  return new Set(taken(s)).size === taken(s).length ? s : null;
}
export const shareUrl = (s: DraftState) => location.href.split('#')[0] + '#d=' + pack(s);
const KEY = 'bs-draft';
export function useDraft() {
  const [s, act] = useReducer<DraftState, Act, undefined>(reduce, undefined, () => {
    const h = location.hash.startsWith('#d=') ? unpack(location.hash.slice(3)) : null;
    if (h) { history.replaceState(null, '', location.href.split('#')[0]); return h; }
    try { return unpack(localStorage.getItem(KEY) ?? '') ?? empty(); } catch { return empty(); }
  });
  // драфт переживает переключение на игру и перезагрузку вкладки
  useEffect(() => { try { localStorage.setItem(KEY, pack(s)); } catch { /* нет места или приватный режим */ } }, [s]);
  return [s, act] as const;
}
export const store = {
  get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* не критично */ } },
};
