import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { enemyThreats, ORDER, outlook, suggest, suggestBans, turn, type Draft } from '../engine/draft.ts';
import { value, type MapView } from '../engine/model.ts';
import { entry, find } from '../engine/search-text.ts';
import { availOf, cleanTag, maxed, readiness as readyFor, type Avail, type Profile } from '../engine/account.ts';
import { setLang } from '../engine/i18n.ts';
import buffies from '../knowledge/buffies.json';
import { parseKnowledge, type GameMap } from '../engine/knowledge.ts';
import { build } from '../engine/builds.ts';
import { MAPS_RU, NAMES } from '../knowledge/names.ts';

const N = 109;
function view(f?: (v: MapView) => void): MapView {
  const v: MapView = { mapIndex: 0, mode: 'gemGrab', n: N, games: 1000, str: new Float32Array(N), syn: new Float32Array(N * N), mat: new Float32Array(N * N), pick: Array(N).fill(50), ban: Array(N).fill(5), pop: new Float32Array(N).fill(1 / N) };
  let s = 5; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5;
  for (let i = 0; i < N; i++) { v.str[i] = r() * 0.4; for (let j = i + 1; j < N; j++) { const t = r() * 0.16; v.mat[i * N + j] = t; v.mat[j * N + i] = -t; const q = r() * 0.06; v.syn[i * N + j] = v.syn[j * N + i] = q; } }
  f?.(v); return v;
}
const D = (o: Partial<Draft> = {}): Draft => ({ first: 'us', us: [], them: [], bans: [], ...o });
const set = (v: MapView, i: number, j: number, x: number) => { v.mat[i * N + j] = x; v.mat[j * N + i] = -x; };

describe('очередь пиков', () => {
  it('1-2-2-1', () => expect(ORDER('us')).toEqual(['us', 'them', 'them', 'us', 'us', 'them']));
  it('следующий ход по составам', () => {
    expect(turn(D())).toBe('us'); expect(turn(D({ us: [1] }))).toBe('them'); expect(turn(D({ us: [1], them: [2] }))).toBe('them');
    expect(turn(D({ us: [1], them: [2, 3] }))).toBe('us'); expect(turn(D({ us: [1, 4, 5], them: [2, 3] }))).toBe('them');
    expect(turn(D({ us: [1, 4, 5], them: [2, 3, 6] }))).toBe(null); expect(turn(D({ first: 'them' }))).toBe('them');
  });
});
describe('советы', () => {
  it('не предлагает занятых, забаненных и недоступных', () => {
    const v = view(), d = D({ us: [1], them: [2, 3], bans: [4, 5], allowed: (i) => i % 2 === 0 });
    for (const a of suggest(v, d)) { expect([1, 2, 3, 4, 5]).not.toContain(a.i); expect(a.i % 2).toBe(0); }
    for (const a of enemyThreats(v, d)) expect([1, 2, 3, 4, 5]).not.toContain(a.i);
    for (const b of suggestBans(v, d)) expect([1, 2, 3, 4, 5]).not.toContain(b.i);
  });
  it('последний пик — контрпик', () => {
    const v = view((v) => { v.str[7] = 0.1; for (const j of [20, 21, 22]) set(v, 7, j, 0.5); });
    expect(suggest(v, D({ first: 'them', us: [30, 31], them: [20, 21, 22] }))[0].i).toBe(7);
  });
  it('первый пик осторожнее: легко контримый сильный боец уступает чуть более слабому, но устойчивому', () => {
    const v = view((v) => { v.mat.fill(0); v.syn.fill(0); v.str.fill(0); v.str[7] = 0.5; v.str[8] = 0.42; for (const j of [40, 41, 42]) { set(v, j, 7, 0.4); v.str[j] = 0.1; } });
    expect(suggest(v, D())[0].i).toBe(8);
    expect(suggest(v, D({ first: 'them', them: [50, 51, 52], us: [60, 61] }))[0].i).toBe(7);
  });
  it('симметрия оценки', () => { const v = view(); expect(value(v, [1, 2, 3], [4, 5, 6])).toBeCloseTo(-value(v, [4, 5, 6], [1, 2, 3]), 5); });
  it('прогноз пустого драфта симметричен и без перекоса', () => {
    const v = view();
    expect(outlook(v, D({ first: 'us' })) + outlook(v, D({ first: 'them' }))).toBeCloseTo(0, 4);
    const flat = view((v) => { v.str.fill(0.3); v.mat.fill(0); v.syn.fill(0); });
    expect(outlook(flat, D())).toBeCloseTo(0, 5);
  });
  it('поправка аккаунта меняет порядок', () => {
    const v = view((v) => { v.str.fill(0); v.mat.fill(0); v.syn.fill(0); v.str[7] = 0.3; v.str[8] = 0.25; });
    const d = { first: 'them' as const, us: [1, 2], them: [3, 4, 5] };
    expect(suggest(v, D(d))[0].i).toBe(7); expect(suggest(v, D({ ...d, bonus: (i) => (i === 7 ? -0.2 : 0) }))[0].i).toBe(8);
  });
  it('укладывается в 300 мс на каждом ходу', () => {
    const v = view(); suggest(v, D());
    for (const d of [D(), D({ first: 'them', them: [1] }), D({ us: [1], them: [2, 3] }), D({ us: [1, 4], them: [2, 3] })]) { const t = performance.now(); suggest(v, d); suggestBans(v, d); expect(performance.now() - t).toBeLessThan(300); }
  });
});
describe('поиск', () => {
  const list = Object.entries(NAMES).map(([id, [ru, en, al]]) => entry(+id, ru, en, al));
  const top = (q: string) => find(list, q)[0]?.key;
  it.each([['мортис', 11], ['vjhnbc', 11], ['mortis', 11], ['ьщкешы', 11], ['мортс', 11], ['морт', 11], ['шел', 0], ['ырудды', 0], ['эдгар', 43], ['едгар', 43], ['8бит', 27], ['8-бит', 27], ['пипер', 15], ['сурж', 38], ['вольт', 38], ['mr p', 31], ['мистер п', 31], ['эль примо', 10], ['примо', 10], ['кактус', 5], ['r-t', 66], ['ларри', 77], ['громожабы', 111], ['жабы', 111]])('%s', (q, id) => expect(top(q as string)).toBe(id));
  it('мусор ничего не находит', () => expect(find(list, 'щщщщщщ')).toHaveLength(0));
  it('карты', () => { const m = Object.entries(MAPS_RU).map(([en, ru]) => entry(en, en, ru)); expect(find(m, 'вжух')[0].key).toBe('Double Swoosh'); expect(find(m, 'belles')[0].key).toBe("Belle's Rock"); expect(find(m, 'pfce[f')[0].key).toBe('Dry Season'); });
});
const FULL: Avail = { gadgets: 2, stars: 2, hyper: true, buffies: [true, true, true] };
const readiness = (p: Profile, id: number, t: Set<number>, av = FULL) => readyFor(p, id, t, av);
describe('аккаунт', () => {
  const b = (id: number, o = {}) => ({ id: 16000000 + id, name: '', power: 11, trophies: 800, highestTrophies: 900, gadgets: [{ id: 1 }, { id: 2 }], starPowers: [{ id: 3 }, { id: 4 }], gears: [{ id: 5 }, { id: 6 }], hyperCharges: [{ id: 7 }], buffies: { gadget: true, starPower: true, hyperCharge: true }, ...o });
  const p: Profile = { tag: '#A', name: 'x', trophies: 1, brawlers: [b(1), b(2, { power: 9 }), b(3, { gadgets: [], hyperCharges: [] })] };
  it('прокачка решает, кого можно взять', () => {
    expect(readiness(p, 1, new Set()).playable).toBe(true); expect(readiness(p, 2, new Set()).playable).toBe(false); expect(readiness(p, 9, new Set()).playable).toBe(false);
    expect(readiness(p, 2, new Set([2]))).toMatchObject({ playable: true, trial: true });
    expect(readiness(p, 3, new Set()).bonus).toBeLessThan(readiness(p, 1, new Set()).bonus);
  });
  it('поправка ограничена', () => { const r = readiness({ ...p, brawlers: [b(1, { gadgets: [], starPowers: [], gears: [], hyperCharges: [], buffies: { gadget: false, starPower: false, hyperCharge: false }, highestTrophies: 0 })] }, 1, new Set()); expect(r.bonus).toBeGreaterThanOrEqual(-0.3); });
  it('не просит того, чего в игре нет: баффи Болта и Дага, второй гаджет, гиперзаряд', () => {
    const seed = new Set(buffies.ids), cat = { starPowers: [1, 2], gadgets: [1, 2], hyperCharges: [1] }, none = { gadget: false, starPower: false, hyperCharge: false };
    const P = (id: number): Profile => ({ ...p, brawlers: [b(id, { buffies: none })] });
    for (const id of [106, 71]) expect(readiness(P(id), id, new Set(), availOf(cat, seed, {}, id)).missing).toEqual([]);
    expect(readiness(P(8), 8, new Set(), availOf(cat, seed, {}, 8)).missing).toEqual(['баффи 0 из 3']);
    // новую баффи сайт узнаёт сам, как только она встретится хоть у одного игрока
    expect(readiness(P(106), 106, new Set(), availOf(cat, seed, { 106: [4, 0, 0] }, 106)).missing).toEqual(['баффи 0 из 1']);
    const one = { ...p, brawlers: [b(1, { gadgets: [{ id: 1 }], starPowers: [], hyperCharges: [], buffies: none })] };
    expect(readiness(one, 1, new Set(), { gadgets: 1, stars: 0, hyper: false, buffies: [false, false, false] }).missing).toEqual([]);
    expect(seed.size).toBe(33);
  });
  it('рамка в мете: только свои бойцы 11 силы, без аккаунта пусто', () => { expect([...maxed(p)].sort()).toEqual([1, 3]); expect(maxed(null).size).toBe(0); expect(maxed({ ...p, brawlers: [] }).size).toBe(0); });
  it('теги', () => { expect(cleanTag(' #2pp0lo ')).toBe('#2PP0L0'); expect(cleanTag('https://x')).toBe(null); expect(cleanTag('')).toBe(null); expect(cleanTag('#ABC!')).toBe(null); });
});
describe('база знаний и сборки', () => {
  const K = parseKnowledge(readFileSync('knowledge/brawlers.txt', 'utf8')), maps: GameMap[] = JSON.parse(readFileSync('knowledge/maps.json', 'utf8'));
  const M = (n: string) => maps.find((m) => m.name === n)!;
  it('109 бойцов, у каждого 2 пассивки и 2 гаджета с текстом', () => { expect(K.size).toBe(109); for (const k of K.values()) { expect(k.sp).toHaveLength(2); expect(k.g).toHaveLength(2); expect(NAMES[k.id]).toBeTruthy(); } });
  it('24 карты, сетка 21×33, по 4 на режим, у каждой есть русское имя', () => {
    expect(maps).toHaveLength(24);
    for (const m of maps) { expect(m.grid).toHaveLength(33); for (const r of m.grid) expect(r).toMatch(/^[.#bwgx]{21}$/); expect(MAPS_RU[m.name]).toBeTruthy(); }
    for (const mode of ['gemGrab', 'brawlBall', 'heist', 'bounty', 'knockout', 'hotZone']) expect(maps.filter((m) => m.mode === mode)).toHaveLength(4);
  });
  const b = (id: number, map: string, foes: number[], allies: number[] = []) => build({ map: M(map), mode: M(map).mode, self: K.get(id)!, foes: foes.map((i) => K.get(i)!), allies: allies.map((i) => K.get(i)!) }, undefined);
  it('сборка меняется от ситуации', () => {
    // Пэм: против танка забирает патроны, рядом со своими лечит
    expect(b(16, 'Hideout', [10, 24, 2]).gadget.slot).toBe(1); expect(b(16, 'Gem Fort', [15, 3, 46], [10, 24]).gadget.slot).toBe(0);
    // Белль: ловушка против убийц
    expect(b(46, 'Shooting Star', [11, 43, 81]).gadget.slot).toBe(0);
    // Скуик: видит в кустах против невидимок
    expect(b(47, 'Undermine', [23, 28, 94]).gadget.slot).toBe(1);
  });
  it('причины про ворота и мяч бывают только в броулболе, про сейф только в ограблении', () => {
    for (const m of maps) for (const self of K.values()) for (const foes of [[11, 10, 15], [43, 24, 2], [15, 3, 46]]) { const r = build({ map: m, mode: m.mode, self, foes: foes.map((i) => K.get(i)!), allies: [] }, undefined), w = r.gadget.why + r.star.why; if (m.mode !== 'brawlBall') expect(w).not.toMatch(/ворот|мяч|броулбол/); if (m.mode !== 'heist') expect(w).not.toMatch(/сейф/); if (m.mode !== 'hotZone') expect(w).not.toMatch(/зону/); }
  });
  it('предлагает только купленное и говорит, чего не хватает', () => {
    const cat = { id: 1, name: 'X', gadgets: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], starPowers: [{ id: 3, name: 'C' }, { id: 4, name: 'D' }], gears: [0, 1, 2, 3, 4, 17].map((i) => ({ id: 62000000 + i, name: '' })) };
    const s = { map: M('Shooting Star'), mode: 'bounty', self: K.get(46)!, foes: [11, 43, 81].map((i) => K.get(i)!), allies: [] };
    const r = build(s, cat, { id: 1, name: '', power: 11, trophies: 0, highestTrophies: 0, gadgets: [{ id: 2 }], starPowers: [{ id: 3 }], gears: [{ id: 62000001 }] });
    expect(r.gadget).toMatchObject({ slot: 1, owned: true, better: 'A' }); expect(r.gears[0].id).toBe(1); expect(r.gears[1].owned).toBe(false);
  });
});
