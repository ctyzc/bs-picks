import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { groupSets, type ApiBattle } from '../collector/sets.ts';
import { Store, readRows } from '../collector/store.ts';
import { keepBest, pickBatch, type Node } from '../collector/queue.ts';

const NOW = Date.UTC(2026, 10, 29, 20, 0, 0);
const T = ['#A', '#B', '#C', '#D', '#E', '#F'];
const at = (minAgo: number) => new Date(NOW - minAgo * 60000).toISOString().replace(/[-:]/g, '');
/** winner — с точки зрения того, чей лог */
function battle(minAgo: number, result: string, o: { rank?: number; tags?: string[]; br?: number[]; flip?: boolean; type?: string } = {}): ApiBattle {
  const tags = o.tags ?? T, br = o.br ?? [1, 2, 3, 4, 5, 6];
  const ps = tags.map((tag, i) => ({ tag, brawler: { id: 16000000 + br[i], name: 'X', power: 11, trophies: o.rank ?? 15 }, bannedBrawler: { id: 16000010 + i },
    stats: { kills: 1, deaths: 2, damageDealt: 100, healing: 5, damageTaken: 50 } }));
  const teams = [ps.slice(0, 3), ps.slice(3)];
  return { battleTime: at(minAgo), event: { id: 15000011, mode: 'gemGrab', map: 'Undermine' }, battle: { mode: 'gemGrab', type: o.type ?? 'soloRanked', result, teams: o.flip ? teams.reverse() : teams } };
}
const other = battle(300, 'victory', { type: 'ranked' });

describe('склейка раундов', () => {
  it('три раунда — один результат', () => {
    const s = groupSets([battle(60, 'victory'), battle(63, 'defeat'), battle(66, 'victory'), other], '#A', NOW);
    expect(s).toHaveLength(1);
    expect([s[0].winsA, s[0].winsB]).toEqual([2, 1]);
    expect(s[0].players[0]).toMatchObject({ rounds: 3, kills: 3 });
  });
  it('логи соперников дают один и тот же ключ и исход', () => {
    const mine = groupSets([battle(60, 'victory'), battle(63, 'victory'), other], '#A', NOW)[0];
    const foe = groupSets([battle(60, 'defeat', { flip: true }), battle(63, 'defeat', { flip: true }), other], '#E', NOW)[0];
    expect(foe.key).toBe(mine.key);
    expect([foe.winsA, foe.a, foe.b]).toEqual([mine.winsA, mine.a, mine.b]);
  });
  it('незаконченный и обрезанный матч пропускаем', () => {
    expect(groupSets([battle(2, 'victory'), other], '#A', NOW)).toHaveLength(0);
    expect(groupSets([battle(60, 'victory')], '#A', NOW)).toHaveLength(0);
  });
  it('обрезанный, но решённый матч берём', () => expect(groupSets([battle(60, 'victory'), battle(63, 'victory')], '#A', NOW)).toHaveLength(1));
  it('Diamond — один бой', () => expect(groupSets([battle(60, 'victory', { rank: 11 })], '#A', NOW)).toHaveLength(1));
  it('ничья и не-ранкед не считаются', () => {
    expect(groupSets([battle(60, 'draw', { rank: 11 })], '#A', NOW)).toHaveLength(0);
    expect(groupSets([other], '#A', NOW)).toHaveLength(0);
  });
  it('другие бойцы — другой драфт', () =>
    expect(groupSets([battle(60, 'victory', { rank: 11 }), battle(63, 'victory', { rank: 11, br: [7, 2, 3, 4, 5, 6] })], '#A', NOW)).toHaveLength(2));
});

describe('хранилище', () => {
  it('повторный прогон не даёт дублей, теги не пишутся', () => {
    const dir = mkdtempSync(tmpdir() + '/bs-');
    const set = groupSets([battle(60, 'victory'), battle(63, 'victory'), other], '#A', NOW)[0];
    const s1 = new Store(dir); expect(s1.add(set, NOW)).toBe(true); expect(s1.add(set, NOW)).toBe(false); s1.save(NOW);
    const s2 = new Store(dir); expect(s2.add(set, NOW)).toBe(false); s2.save(NOW);
    const rows = [...readRows(dir)];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ map: 0, rank: 15, a: [1, 2, 3], b: [4, 5, 6], winsA: 2, winsB: 0, bans: [10, 11, 12, 13, 14, 15] });
    expect(JSON.stringify(rows)).not.toContain('#');
  });
});

describe('очередь', () => {
  const mk = (n: number, r: number, seen: number, pre: string): [string, Node][] => Array.from({ length: n }, (_, i) => [pre + i, { r, seen: seen + i, next: 0 }]);
  it('высокие ранги не теряются, даже если низкие играли позже и их намного больше', () => {
    const known = new Map([...mk(300, 18, 1000, 'L'), ...mk(5000, 14, 900000, 'M'), ...mk(5000, 11, 990000, 'D')]), b = pickBatch(known, 400, 5);
    expect(b).toHaveLength(400); expect(b.filter((t) => t[0] === 'L')).toHaveLength(200); expect(b.filter((t) => t[0] === 'D').length).toBeLessThanOrEqual(80);
    expect(keepBest(known, 400).filter(([t]) => t[0] === 'L')).toHaveLength(300);
  });
  it('если высоких нет, берёт остальных; недавно просмотренных пропускает', () => {
    const known = new Map([...mk(50, 11, 1, 'D')]); expect(pickBatch(known, 400, 5)).toHaveLength(50);
    for (const v of known.values()) v.next = 10; expect(pickBatch(known, 400, 5)).toHaveLength(0);
  });
});
