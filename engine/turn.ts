// Когда звать игрока: начались баны или пришёл его пик. По одному разу на каждый ход.
import { ORDER, type Side } from './draft.ts';
import type { Seen, Unsure } from './scan-session.ts';
export type Cue = 'ban' | 'pick';
/** Пик считается наступившим, только если сам экран уже дошёл до пиков: остаток прошлого драфта звать не должен. */
export function cue(seen: Seen | null, s: { bansDone: boolean; me: number | null; mine: boolean }): { key: string; kind: Cue } | null {
  if (!seen?.live || !seen.epoch) return null;
  if (!seen.pick) return s.bansDone ? null : { key: `${seen.epoch}:ban`, kind: 'ban' };
  return s.bansDone && s.mine ? { key: `${seen.epoch}:pick:${s.me}`, kind: 'pick' } : null;
}
/** Чей слот следующий, если неузнанные портреты считать занятыми: боец уже взят, просто мы не поняли кто. */
export function upNext(s: { first: Side; us: (number | null)[]; them: (number | null)[] }, unsure: Pick<Unsure, 'kind' | 'i'>[]): { side: Side; i: number } | null {
  const full = { us: s.us.map((x) => x !== null), them: s.them.map((x) => x !== null) };
  for (const u of unsure) if (u.kind === 'us' || u.kind === 'them') full[u.kind][u.i] = true;
  const n = { us: full.us.filter(Boolean).length, them: full.them.filter(Boolean).length }, seen = { us: 0, them: 0 };
  for (const side of ORDER(s.first)) if (++seen[side] > n[side]) return { side, i: full[side].indexOf(false) };
  return null;
}
