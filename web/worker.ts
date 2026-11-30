import { decode, sig, viewFor, type MapView, type Model, type RawModel } from '../engine/model.ts';
import { adviceRank, enemyThreats, outlook, suggest, suggestBans, turn, type Draft } from '../engine/draft.ts';
let model: Model | null = null;
const views = new Map<number, MapView>();
export interface Ask { id: number; map: number; phase: 'ban' | 'pick'; d: Omit<Draft, 'allowed' | 'bonus' | 'duel'>; allowed: boolean[] | null; bonus: number[] | null; nextAllowed: boolean[] | null; nextBonus: number[] | null; foe: number[] | null; duel: Draft['duel'] | null; nextDuel: Draft['duel'] | null; check: number | null }
onmessage = (e: MessageEvent<{ model: RawModel } | Ask>) => {
  if ('model' in e.data) { model = decode(e.data.model); views.clear(); return; }
  if (!model) return;
  const q = e.data, t0 = performance.now();
  let v = views.get(q.map); if (!v) views.set(q.map, (v = viewFor(model, q.map)));
  const wrap = (al: boolean[] | null, bo: number[] | null, du: Draft['duel'] | null = q.duel): Draft => ({ ...q.d, duel: du ?? undefined, allowed: al ? (i) => al[i] : undefined, bonus: bo ? (i) => bo[i] : undefined, foe: q.foe ? (i) => q.foe![i] : undefined });
  const d = wrap(q.allowed, q.bonus), t = turn(q.d);
  const res: Record<string, unknown> = { id: q.id, win: sig(outlook(v, d)), turn: t };
  if (q.phase === 'ban') res.bans = suggestBans(v, d);
  else if (t === 'us') res.picks = suggest(v, d).slice(0, 12);
  else if (t === 'them') {
    res.threats = enemyThreats(v, d);
    if (q.d.us.length < 3) res.next = suggest(v, wrap(q.nextAllowed, q.nextBonus, q.nextDuel), 20).slice(0, 4);
  }
  if (q.check !== null) res.rank = adviceRank(v, wrap(q.allowed, q.bonus), q.check);
  res.ms = Math.round(performance.now() - t0);
  postMessage(res);
};
