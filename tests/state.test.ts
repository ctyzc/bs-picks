import { describe, expect, it } from 'vitest';
import { blocked, empty, nextSlot, pack, reduce, stage, unpack, type Act, type DraftState } from '../web/state.ts';
const run = (s: DraftState, ...a: Act[]) => a.reduce(reduce, s), put = (...ids: number[]): Act[] => ids.map((id) => ({ t: 'put', id }));
const start = () => empty({ map: 1 });
describe('этапы драфта', () => {
  it('сначала шесть банов, потом пики сами', () => {
    const s = run(start(), ...put(1, 2, 3, 4, 5)); expect(stage(s)).toBe('ban'); expect(nextSlot(s)).toEqual({ kind: 'ban', i: 5 });
    const t = run(s, ...put(6)); expect(stage(t)).toBe('pick'); expect(nextSlot(t)).toEqual({ kind: 'us', i: 0 });
  });
  it('баны можно закончить раньше и вернуться к ним', () => {
    const s = run(start(), ...put(1), { t: 'stage', v: 'pick' }); expect(stage(s)).toBe('pick');
    const b = run(s, { t: 'stage', v: 'ban' }); expect(stage(b)).toBe('ban'); expect(nextSlot(b)).toEqual({ kind: 'ban', i: 1 });
  });
  it('обе команды могут забанить одного бойца, одна команда дважды — нет', () => {
    const s = run(start(), ...put(1, 1)); expect(s.bans).toEqual([1, null, null, null, null, null]);
    const t = run(s, ...put(2, 3, 1)); expect(t.bans).toEqual([1, 2, 3, 1, null, null]);
  });
  it('забаненного и взятого пикнуть нельзя', () => {
    const s = run(start(), ...put(1), { t: 'stage', v: 'pick' }, ...put(1, 7, 7)); expect(s.us[0]).toBe(7); expect(s.them[0]).toBe(null); expect(blocked(s, nextSlot(s)).has(1)).toBe(true);
  });
  it('очередь 1-2-2-1 доходит до конца', () => {
    for (const first of ['us', 'them'] as const) { const s = run(empty({ map: 1, first, bansDone: true }), ...put(1, 2, 3, 4, 5, 6)); expect(stage(s)).toBe('done'); expect(first === 'us' ? s.us : s.them).toEqual([1, 4, 5]); }
  });
  it('отмена и замена', () => {
    const s = run(empty({ map: 1, bansDone: true, me: 1 }), ...put(1, 2)); expect(run(s, { t: 'undo' }).them).toEqual([null, null, null]); expect(run(s, { t: 'undo' }).me).toBe(1);
    const c = run(s, { t: 'clear', s: { kind: 'us', i: 0 } }, ...put(9)); expect(c.us[0]).toBe(9);
    const full = run(empty({ map: 1, bansDone: true }), ...put(1, 2, 3, 4, 5, 6), { t: 'clear', s: { kind: 'us', i: 1 } }); expect(stage(full)).toBe('pick'); expect(stage(run(full, ...put(8)))).toBe('done');
  });
  it('ссылка сохраняет драфт, испорченная отвергается', () => {
    const s = run(empty({ map: 15000011, me: 2 }), ...put(1, 2, 3, 1, 5, 6, 7, 8)); expect(unpack(pack(s))).toEqual({ ...s, past: [] });
    for (const h of ['', 'x', '1.u.1.1-1-.7--.7--.', '1.u.1.7--.7--.--.']) expect(unpack(h)).toBe(null);
    expect(unpack('15000011.m.u.1.-----.--.--.')).toBe(null); // ссылка старой версии
  });
  it('монетка, потом карта, потом баны; смена карты не спрашивает монетку, новый матч спрашивает', () => {
    const a = empty(); expect(a.coin).toBe(false);
    const b = run(a, { t: 'coin', v: 'them' }); expect([b.coin, b.first, b.map]).toEqual([true, 'them', null]);
    const c = run(b, { t: 'map', id: 5 }); expect(stage(c)).toBe('ban');
    const d = run(c, { t: 'newMap' }); expect([d.coin, d.first, d.map]).toEqual([true, 'them', null]); expect(run(d, { t: 'toCoin' }).coin).toBe(false);
    const done = run(empty({ map: 5, bansDone: true }), ...put(1, 2, 3, 4, 5, 6)); expect(run(done, { t: 'newMap' }).coin).toBe(false);
  });
});
