import { useEffect, useReducer } from 'preact/hooks';
import { ORDER, type Side } from '../engine/draft.ts';
import type { Seen } from '../engine/scan-session.ts';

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
  | { t: 'put'; id: number } | { t: 'clear'; s: Slot } | { t: 'target'; s: Slot | null } | { t: 'stage'; v: 'ban' | 'pick' } | { t: 'undo' } | { t: 'reset' } | { t: 'newMap' } | { t: 'load'; s: DraftState } | { t: 'seen'; was: Seen | null; now: Seen } | { t: 'fill'; s: Slot; id: number };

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
    case 'seen': return applySeen(s, a.was, a.now);
    case 'fill': return fill({ ...s, past: push(s) }, a.s, a.id);
  }
}
/** Поставить бойца точно в слот. Тот же боец из другого слота той же половины уходит: на экране он стоит только в одном месте. */
function fill(s: DraftState, slot: Slot, id: number): DraftState {
  let n = s;
  for (const k of ['us', 'them'] as const) at(s, k).forEach((x, i) => { if (x === id) n = write(n, { kind: k, i }, null); });
  s.bans.forEach((x, i) => { if (x === id && (slot.kind !== 'ban' || (i < 3) === (slot.i < 3))) n = write(n, { kind: 'ban', i }, null); });
  return { ...write(n, slot, id), target: null };
}
/** Слияние с экраном: слот меняется, только если изменилось само распознанное, поэтому ручная правка остаётся. */
export function applySeen(s: DraftState, was: Seen | null, now: Seen): DraftState {
  let n = s, same = was && was.epoch === now.epoch ? was : null;
  // новый драфт на экране; при первом подключении начатый руками драфт не стираем
  if (!same && now.epoch && (was?.epoch ? taken(s).length > 0 || s.map !== null : stage(s) === 'done')) n = empty({ past: push(s) });
  if (now.first && now.first !== same?.first) n = { ...n, first: now.first, coin: true };
  if (now.me !== null && now.me !== same?.me) n = { ...n, me: now.me };
  for (const k of ['us', 'them'] as const) now[k].forEach((id, i) => { if (id !== null && id !== same?.[k][i] && n[k][i] !== id) n = fill(n, { kind: k, i }, id); });
  // баны сравниваем наборами: игроки меняются местами, и значки переезжают вместе с ними
  for (const [k, base] of [['banUs', 0], ['banThem', 3]] as const) {
    const old = has(same?.[k] ?? []), half = () => n.bans.slice(base, base + 3), add = has(now[k]).filter((id) => !old.includes(id)), gone = old.filter((id) => !now[k].includes(id));
    for (const id of gone) if (now[k].every((x) => x !== null) && new Set(now[k]).size === 3) { const i = half().indexOf(id); if (i >= 0) n = write(n, { kind: 'ban', i: base + i }, null); }
    for (const id of add) { if (half().includes(id)) continue; const i = half().indexOf(null); if (i >= 0) n = fill(n, { kind: 'ban', i: base + i }, id); }
  }
  if (now.pick && !same?.pick) n = { ...n, bansDone: true, target: null };
  return n === s ? s : { ...n, past: n.past === s.past ? push(s) : n.past };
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
