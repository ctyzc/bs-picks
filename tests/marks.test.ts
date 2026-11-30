import { describe, expect, it } from 'vitest';
import { applyMarks, cleanMarks, MY, nextMark, withMark } from '../engine/marks.ts';
import { suggest } from '../engine/draft.ts';
import { forMap } from '../engine/personal.ts';
import { viewFor, type Model } from '../engine/model.ts';
const N = 30, ids = [...Array(N).keys()], z = () => new Int8Array(N * N), str = ids.map((i) => 0.6 - i * 0.02);
const M = { v: 1, built: '', q: 100, ids, n: N, ix: new Map(ids.map((i) => [i, i])), modes: ['gemGrab'], maps: [{ id: 50, name: 'M', mode: 'gemGrab', n: 5000 }], str: [str], pick: [ids.map(() => 500)], win: [ids.map(() => 250)], ban: [ids.map(() => 10)], synG: z(), synM: z(), matG: z(), matM: z(), nVs: new Uint16Array(N * N), nWith: new Uint16Array(N * N), stat: {}, trial: [], buffies: {}, info: {} } as unknown as Model;
const draft = (m: Record<number, 'my' | 'no'>) => { const r = applyMarks(ids, m, null, null); return { first: 'us' as const, us: [], them: [], bans: [], allowed: r.allowed ? (i: number) => r.allowed![i] : undefined, bonus: r.bonus ? (i: number) => r.bonus![i] : undefined }; };
const top = (m: Record<number, 'my' | 'no'>) => suggest(viewFor(M, 0), draft(m)).map((a) => a.i);
describe('отметки бойцов', () => {
  it('без отметок ничего не меняется', () => { const a = [true], b = [0]; expect(applyMarks([1], {}, a, b)).toEqual({ allowed: a, bonus: b }); expect(applyMarks([1], { 7: 'no' }, null, null)).toEqual({ allowed: null, bonus: null }); });
  it('«не предлагать» убирает из советов, остальных не теряет', () => { const t = top({ 0: 'no', 1: 'no' }); expect(t).not.toContain(0); expect(t).not.toContain(1); expect(t[0]).toBe(2); });
  it('«мой боец» поднимает, но слабого сильным не делает', () => { const k = (m: Record<number, 'my' | 'no'>) => top(m).indexOf(4); expect(k({ 4: 'my' })).toBeLessThan(k({})); expect(top({ 25: 'my' })[0]).not.toBe(25); expect(MY).toBeLessThan(0.15); });
  it('недоступного бойца отметка не открывает', () => expect(applyMarks([1, 2], { 1: 'my' }, [false, true], [0, 0.1])).toEqual({ allowed: [false, true], bonus: [MY, 0.1] }));
  it('в пиках на карте работает так же', () => { const r = forMap(M, 0, { marks: { 0: 'no', 4: 'my' } }); expect(r.picks.map((p) => p.id)).not.toContain(0); expect(r.picks.map((p) => p.id)).toContain(4); });
  it('отмечены все: пусто, без ошибки', () => { const all = Object.fromEntries(ids.map((i) => [i, 'no' as const])); expect(top(all)).toEqual([]); expect(forMap(M, 0, { marks: all }).picks).toEqual([]); });
  it('круг нажатий и снятие', () => { expect([undefined, 'my', 'no'].map((x) => nextMark(x as 'my'))).toEqual(['my', 'no', undefined]); expect(withMark({ 1: 'no' }, 1, undefined)).toEqual({}); });
  it('испорченное хранилище не ломает', () => { for (const x of [null, [], 'a', 5]) expect(cleanMarks(x)).toEqual({}); expect(cleanMarks({ 1: 'my', 2: 'x', a: 'no', 3: 'no' })).toEqual({ 1: 'my', 3: 'no' }); });
});
