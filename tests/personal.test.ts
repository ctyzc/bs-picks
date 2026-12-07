import { describe, expect, it } from 'vitest';
import { analyze, ENOUGH, expOf, foeOf, forMap, type Battle } from '../engine/personal.ts';
import { readiness, type Profile } from '../engine/account.ts';
import { suggestBans } from '../engine/draft.ts';
import { sig, viewFor, type Model } from '../engine/model.ts';

let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const N = 30, ids = [...Array(N).keys()], z = () => new Int8Array(N * N);
/** Модель без перекосов: все бойцы равны, кроме заданных. */
const model = (str: Record<number, number> = {}): Model => ({ v: 1, built: '', q: 100, ids, n: N, ix: new Map(ids.map((i) => [i, i])), modes: ['gemGrab'], maps: [{ id: 50, name: 'M', mode: 'gemGrab', n: 5000 }], str: [ids.map((i) => str[i] ?? 0)], pick: [ids.map(() => 500)], win: [ids.map(() => 250)], ban: [ids.map(() => 50)], synG: z(), synM: z(), matG: z(), matM: z(), nVs: new Uint16Array(N * N), nWith: new Uint16Array(N * N), stat: {}, trial: [], catalog: null, info: {} } as unknown as Model);
const draw = (k: number, skip: number[]) => { const s = new Set<number>(); while (s.size < k) { const x = Math.floor(rnd() * N); if (!skip.includes(x)) s.add(x); } return [...s]; };
const game = (t: number, me: number, p: (b: { allies: number[]; foes: number[] }) => number): Battle => { const o = draw(5, [me]), allies = o.slice(0, 2), foes = o.slice(2), won = rnd() < p({ allies, foes }); return { t, map: 50, rank: 15, me, allies, foes, won, w: won ? 2 : 1, l: won ? 1 : 2 }; };
const M = model();

describe('личная статистика', () => {
  it('заложенное мастерство находится, остальные бойцы около нуля', () => {
    const h = analyze(M, Array.from({ length: 600 }, (_, t) => { const me = t % 3; return game(t, me, () => sig(me === 1 ? 0.8 : 0)); }), { now: 600 });
    expect(expOf(h, 1)).toBe(0.15); expect(expOf(h, 0)).toBeLessThan(0.05); expect(expOf(h, 2)).toBeLessThan(0.05);
  });
  it('на чистом шуме поправки маленькие', () => { const h = analyze(M, Array.from({ length: 200 }, (_, t) => game(t, t % 10, () => 0.5)), { now: 200 }); const a = [...Array(10).keys()].map((i) => Math.abs(expOf(h, i))); expect(a.reduce((x, y) => x + y) / 10).toBeLessThan(0.13); expect(Math.max(...a)).toBeLessThan(0.35); });
  it('три победы подряд ещё не опыт', () => { const h = analyze(M, [1, 2, 3].map((t) => game(t, 4, () => 1)), { now: 10 }); expect(expOf(h, 4)).toBeLessThan(0.15); expect(ENOUGH).toBeGreaterThan(3); });
  it('общий уровень игрока не делает всех бойцов сильнее', () => { const h = analyze(M, Array.from({ length: 400 }, (_, t) => game(t, t % 4, () => sig(0.6))), { now: 400 }); expect(h.level).toBeGreaterThan(0.35); for (let i = 0; i < 4; i++) expect(Math.abs(expOf(h, i))).toBeLessThan(0.13); });
  it('победа слабым составом ценится выше, чем сильным', () => { const s = model({ 1: 0.8, 2: -0.8 }), list = [1, 2].flatMap((me) => Array.from({ length: 30 }, (_, t) => ({ ...game(t, me, () => 0), allies: [10, 11], foes: [20, 21, 22], won: t % 2 === 0 }))), h = analyze(s, list); expect(h.me.get(2)!.z).toBeGreaterThan(h.me.get(1)!.z + 0.2); });
  it('неудобный соперник находится', () => { const h = analyze(M, Array.from({ length: 800 }, (_, t) => game(t, t % 5, (b) => sig(b.foes.includes(12) ? -1.2 : 0))), { now: 800 }); expect(foeOf(h, 12)).toBeGreaterThan(0.15); expect(foeOf(h, 13)).toBeLessThan(0.12); });
  it('пусто, незнакомая карта и новый боец не ломают', () => { expect(analyze(M, [])).toMatchObject({ n: 0, wins: 0, level: 0 }); const h = analyze(M, [{ ...game(1, 3, () => 1), map: 999 }, { ...game(2, 3, () => 1), foes: [500, 1, 2] }]); expect(h.n).toBe(2); for (const c of [...h.me.values(), ...h.foe.values()]) expect(Number.isFinite(c.z)).toBe(true); expect(expOf(h, 77)).toBe(0); });
});
describe('поправка за опыт', () => {
  const p = { tag: '#2PP', name: '', trophies: 0, brawlers: [{ id: 16000001, name: '', power: 11, trophies: 1500, highestTrophies: 1500, gadgets: [{ id: 1 }, { id: 2 }], starPowers: [{ id: 3 }, { id: 4 }], gears: [{ id: 5 }, { id: 6 }], hyperCharges: [{ id: 7 }] }] } as Profile, av = { gadgets: 2, stars: 2, hyper: true, buffies: [false, false, false] as [boolean, boolean, boolean] };
  it('с историей кубки не считаются, без истории как раньше', () => { expect(readiness(p, 1, new Set(), av, () => 0).bonus).toBe(0); expect(readiness(p, 1, new Set(), av, () => -0.1).bonus).toBeCloseTo(-0.1); expect(readiness(p, 1, new Set(), av).bonus).toBeGreaterThan(0.03); });
  it('ограничена', () => { expect(readiness(p, 1, new Set(), av, () => 5).bonus).toBe(0.15); expect(readiness(p, 1, new Set(), av, () => -5).bonus).toBe(-0.5); });
});
describe('три пика и три бана', () => {
  const str = { 0: 0.5, 1: 0.45, 2: 0.4, 3: 0.35, 4: 0.3, 5: 0.28 };
  it('без аккаунта это сильнейшие на карте', () => { const r = forMap(model(str), 0); expect(r.picks.map((x) => x.id)).toEqual([0, 1, 2]); expect(r.bans).toHaveLength(3); });
  it('недоступных не советует и свои пики банить не зовёт', () => { const r = forMap(model(str), 0, { ready: (id) => ({ playable: id !== 0 && id !== 1, bonus: 0 }) }); expect(r.picks.map((x) => x.id)).toEqual([2, 3, 4]); for (const b of r.bans) expect([2, 3, 4]).not.toContain(b.id); expect(r.bans.map((b) => b.id)).toContain(0); });
  it('своего сильного бойца 11 силы банить не зовёт, даже если он не в тройке', () => {
    const r = forMap(model(str), 0, { ready: (id) => ({ playable: id >= 2, bonus: 0 }) });
    expect(r.picks.map((x) => x.id)).toEqual([2, 3, 4]); expect(r.bans.map((b) => b.id)).not.toContain(5); expect(r.bans.map((b) => b.id)).toEqual(expect.arrayContaining([0, 1]));
  });
  it('личный опыт меняет порядок пиков', () => { const r = forMap(model(str), 0, { ready: (id) => ({ playable: true, bonus: id === 4 ? 0.3 : 0 }) }); expect(r.picks[0].id).toBe(4); });
  it('неудобный лично тебе соперник поднимается в банах', () => {
    const m = model({ 20: 0.1, 21: 0.1, 22: 0.1, 23: 0.1 }), hist = analyze(m, Array.from({ length: 900 }, (_, t) => game(t, t % 3, (b) => sig(b.foes.includes(23) ? -2 : 0))), { now: 900 });
    expect(forMap(m, 0, { hist }).bans[0].id).toBe(23); expect(forMap(m, 0, { hist }).bans[0].vs!.n).toBeGreaterThan(50);
  });
  it('враг, который бьёт избранного на карте, поднимается в банах; самого избранного не банит', () => {
    const m = model(str); m.matG[10 * N + 20] = -40; // 20 бьёт 10 на 0,4
    expect(forMap(m, 0).bans.map((b) => b.id)).not.toContain(20);
    const r = forMap(m, 0, { favs: [10] }); expect(r.bans[0].id).toBe(20); expect(r.bans[0].vsMine?.i).toBe(10);
    const both = forMap(m, 0, { favs: [10, 20] }); expect(both.bans.map((b) => b.id)).not.toContain(20); expect(both.bans.map((b) => b.id)).not.toContain(10);
  });
  it('с аккаунтом сильный свой боец тоже учитывается, но слабее избранного', () => {
    const m = model(str); m.matG[4 * N + 20] = -100; // 20 бьёт 4 (свой, сильный)
    const own = forMap(m, 0, { ready: (id) => ({ playable: id === 4, bonus: 0 }) }), fav = forMap(m, 0, { favs: [4], ready: (id) => ({ playable: id === 4, bonus: 0 }) });
    const at = (r: typeof own) => r.bans.findIndex((b) => b.id === 20);
    expect(at(own)).toBeGreaterThanOrEqual(0); expect(at(fav)).toBeGreaterThanOrEqual(0);
    expect(own.bans[at(own)].threat).toBeLessThan(fav.bans[at(fav)].threat);
  });
  it('любимый боец на всех картах: враг против него поднимается, сам любимый не в банах', () => {
    const m = model(str); m.matG[10 * N + 20] = -100;
    const r = forMap(m, 0, { marks: { 10: 'my' } }); expect(r.bans.map((b) => b.id)).toContain(20); expect(r.bans.find((b) => b.id === 20)?.vsMine?.i).toBe(10);
    expect(forMap(m, 0, { marks: { 20: 'my' } }).bans.map((b) => b.id)).not.toContain(20);
  });
  it('забаненных и взятых нет нигде', () => { const r = forMap(model(str), 0, { d: { first: 'us', us: [], them: [], bans: [0, 3] } }); expect(r.picks.map((x) => x.id)).not.toContain(0); expect(r.bans.map((x) => x.id)).not.toContain(3); });
  it('без аккаунта баны те же, что в драфте, но не повторяют пики', () => { const m = model(str), top = [0, 1, 2], list = suggestBans(viewFor(m, 0), { first: 'them', us: [], them: [], bans: [], allowed: () => true }); expect(forMap(m, 0).bans.map((b) => b.i)).toEqual(list.filter((b) => b.threat > 0 && !top.includes(b.i)).slice(0, 3).map((b) => b.i)); });
});
