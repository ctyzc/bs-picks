import { useEffect, useReducer } from 'preact/hooks';
import { ORDER, type Side } from '../engine/draft.ts';

export type Slot = { kind: 'ban' | 'us' | 'them'; i: number };
export type Stage = 'ban' | 'pick' | 'done';
/** bans: 0–2 наши, 3–5 соперника. Команды банят вслепую, поэтому один боец может быть в обеих половинах. */
export interface DraftState {
  map: number | null; first: Side; bansDone: boolean;
  /** Монетка выбрана. Порядок: карта, монетка, баны, пики. */
  coin: boolean;
  bans: (number | null)[]; us: (number | null)[]; them: (number | null)[];
  me: number | null; target: Slot | null; past: string[];
}
export const empty = (o: Partial<DraftState> = {}): DraftState => ({ map: null, first: 'us', coin: false, bansDone: false, bans: Array(6).fill(null), us: Array(3).fill(null), them: Array(3).fill(null), me: null, target: null, past: [], ...o });
export type Act =
  | { t: 'map'; id: number } | { t: 'coin'; v: Side } | { t: 'toCoin' } | { t: 'toMap' } | { t: 'me'; i: number | null }
  | { t: 'put'; id: number } | { t: 'clear'; s: Slot } | { t: 'target'; s: Slot | null } | { t: 'stage'; v: 'ban' | 'pick' } | { t: 'undo' } | { t: 'reset' } | { t: 'newMap' } | { t: 'load'; s: DraftState };

export const stage = (s: DraftState): Stage => (!s.bansDone ? 'ban' : [...s.us, ...s.them].every((x) => x !== null) && !s.target ? 'done' : 'pick');
/** Слот, куда попадёт следующий боец. */
export function nextSlot(s: DraftState): Slot | null {
  const st = stage(s);
  if (s.target && (s.target.kind === 'ban') === (st === 'ban')) return s.target;
  if (st === 'ban') { const i = s.bans.indexOf(null); return i >= 0 ? { kind: 'ban', i } : null; }
  const u = s.us.filter((x) => x !== null).length, t = s.them.filter((x) => x !== null).length;
  let a = 0, b = 0;
  for (const side of ORDER(s.first)) { if (side === 'us') { if (++a > u) return { kind: 'us', i: s.us.indexOf(null) }; } else if (++b > t) return { kind: 'them', i: s.them.indexOf(null) }; }
  return null;
}
const has = (a: (number | null)[]) => a.filter((x): x is number => x !== null);
export const taken = (s: DraftState) => [...has(s.bans), ...has(s.us), ...has(s.them)];
/** Кого нельзя поставить в этот слот. В банах повтор запрещён только внутри своей команды. */
export const blocked = (s: DraftState, slot: Slot | null): Set<number> => {
  if (slot?.kind === 'ban') return new Set([...has(slot.i < 3 ? s.bans.slice(0, 3) : s.bans.slice(3)), ...has(s.us), ...has(s.them)]);
  return new Set(taken(s));
};
const at = (s: DraftState, k: Slot['kind']) => (k === 'ban' ? s.bans : k === 'us' ? s.us : s.them);
function write(s: DraftState, slot: Slot, v: number | null): DraftState {
  const a = [...at(s, slot.kind)]; a[slot.i] = v;
  return { ...s, [slot.kind === 'ban' ? 'bans' : slot.kind]: a };
}
const snap = ({ past: _, target: __, ...s }: DraftState) => JSON.stringify(s);
const push = (s: DraftState) => [...s.past.slice(-30), snap(s)];
export function reduce(s: DraftState, a: Act): DraftState {
  switch (a.t) {
    case 'map': return { ...s, map: a.id, past: [] };
    case 'coin': return { ...s, first: a.v, coin: true };
    case 'toCoin': return { ...s, coin: false };
    case 'toMap': return { ...s, map: null };
    case 'me': return { ...s, me: a.i };
    case 'put': {
      const slot = nextSlot(s);
      if (!slot || blocked(s, slot).has(a.id)) return s;
      const n = { ...write(s, slot, a.id), target: null, past: push(s) };
      return slot.kind === 'ban' && n.bans.every((x) => x !== null) ? { ...n, bansDone: true } : n;
    }
    case 'clear': return { ...write(s, a.s, null), target: a.s, past: push(s) };
    case 'target': return { ...s, target: a.s };
    case 'stage': return { ...s, bansDone: a.v === 'pick', target: null, past: push(s) };
    case 'undo': { const p = s.past.at(-1); return p ? { ...JSON.parse(p), me: s.me, target: null, past: s.past.slice(0, -1) } : s; }
    case 'reset': return empty({ map: s.map, first: s.first, coin: s.coin, me: s.me, past: push(s) });
    // посреди драфта меняют ошибочную карту, а после конца начинается новый матч с новой монеткой
    case 'newMap': return empty({ first: s.first, coin: stage(s) !== 'done' });
    case 'load': return a.s;
  }
}
export const pack = (s: DraftState) => [s.map ?? 0, s.coin ? s.first[0] : 'x', s.bansDone ? 1 : 0, ...[s.bans, s.us, s.them].map((a) => a.map((x) => x ?? '').join('-')), s.me ?? ''].join('.');
export function unpack(h: string): DraftState | null {
  const p = h.split('.'); if (p.length !== 7 || !/^\d+$/.test(p[0])) return null;
  const list = (t: string, n: number) => { const a = t.split('-').map((x) => (/^\d{1,3}$/.test(x) ? +x : null)); return Array.from({ length: n }, (_, i) => a[i] ?? null); };
  const s = empty({ map: +p[0] || null, first: p[1] === 't' ? 'them' : 'us', coin: p[1] !== 'x', bansDone: p[2] === '1', bans: list(p[3], 6), us: list(p[4], 3), them: list(p[5], 3), me: /^[012]$/.test(p[6]) ? +p[6] : null });
  const uniq = (a: number[]) => new Set(a).size === a.length, picks = [...has(s.us), ...has(s.them)], bans = has(s.bans);
  return uniq(picks) && uniq(has(s.bans.slice(0, 3))) && uniq(has(s.bans.slice(3))) && !picks.some((x) => bans.includes(x)) ? s : null;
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
