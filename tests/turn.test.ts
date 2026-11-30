import { describe, expect, it } from 'vitest';
import { cue, upNext } from '../engine/turn.ts';
import type { Seen } from '../engine/scan-session.ts';
const seen = (o: Partial<Seen> = {}): Seen => ({ epoch: 1, live: true, first: 'us', me: 0, pick: false, us: [null, null, null], them: [null, null, null], banUs: [null, null, null], banThem: [null, null, null], ...o });
describe('сигнал «твой ход»', () => {
  it('зовёт на баны и на свой пик', () => { expect(cue(seen(), { bansDone: false, me: 0, mine: false })?.kind).toBe('ban'); expect(cue(seen({ pick: true }), { bansDone: true, me: 0, mine: true })?.kind).toBe('pick'); });
  it('молчит на чужом пике, без экрана и до драфта', () => { expect(cue(seen({ pick: true }), { bansDone: true, me: 0, mine: false })).toBe(null); expect(cue(seen({ live: false }), { bansDone: false, me: 0, mine: false })).toBe(null); expect(cue(null, { bansDone: false, me: 0, mine: false })).toBe(null); expect(cue(seen({ epoch: 0 }), { bansDone: false, me: 0, mine: false })).toBe(null); });
  it('остаток прошлого драфта не зовёт на пик, пока на экране баны', () => { expect(cue(seen({ epoch: 2 }), { bansDone: true, me: 1, mine: true })).toBe(null); });
  it('в одном драфте ключ хода один, в новом другой', () => { const a = cue(seen(), { bansDone: false, me: null, mine: false })!, b = cue(seen({ banUs: [1, null, null] }), { bansDone: false, me: 0, mine: false })!, c = cue(seen({ epoch: 2 }), { bansDone: false, me: 0, mine: false })!; expect(a.key).toBe(b.key); expect(a.key).not.toBe(c.key); });
  it('игроки поменялись местами: новый ход зовёт снова', () => { const p = seen({ pick: true }); expect(cue(p, { bansDone: true, me: 0, mine: true })!.key).not.toBe(cue(p, { bansDone: true, me: 1, mine: true })!.key); });
});
describe('очередь с неузнанными портретами', () => {
  const s = { first: 'them' as const, us: [39, 43, null], them: [107, 50, null] };
  it('неузнанный последний пик соперника не задерживает наш ход', () => { expect(upNext(s, [])).toEqual({ side: 'them', i: 2 }); expect(upNext(s, [{ kind: 'them', i: 2 }])).toEqual({ side: 'us', i: 2 }); });
  it('неузнанный бан на очередь не влияет, полный драфт ничей', () => { expect(upNext(s, [{ kind: 'banThem', i: 2 }])?.side).toBe('them'); expect(upNext({ ...s, us: [1, 2, 3], them: [4, 5, 6] }, [])).toBe(null); });
});
