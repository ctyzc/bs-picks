import { uniqueByDate, describe, expect, it } from 'vitest';
import { changedBrawlers, mergePatches, parsePatches } from '../collector/patches.ts';
import { trends, type TrendRow } from '../model/trend.ts';
const N = new Map([['VINCE', 110], ['MR. P', 31], ['EL PRIMO', 10], ['LARRY & LAWRIE', 77], ['SHELLY', 0]]);
const W = `== Maintenance - Novemeber 11 ==\nтекст\n'''⚖️ BALANCE CHANGES ⚖️'''\n\nVINCE\n\n* урон\n\nMR. P\n* x\n[[El Primo]]\n\n== Release Notes December 2026 ==\n=== NEW Brawlers ===\nShelly\n=== Balance Changes ===\n=== Buffs ===\nLarry & Lawrie\n* x\n\n== Maintenance - March 4 ==\nBalance changes\nVINCE\n\n== Maintenance - December 20th ==\nтолько исправления\n\n== Maintenance - December 30 ==\nbalance changes\n`;
const parse = (today: string) => parsePatches(W, 2026, today, N, today);
describe('автопатчи', () => {
  it('находит баланс, терпит опечатку в месяце, берёт только изменённых', () => { expect(parse('2026-11-20').find((p) => p.date === '2026-11-11')).toMatchObject({ brawlers: [10, 31, 110] }); });
  it('новый боец до раздела баланса изменённым не считается', () => { expect(parse('2026-12-05').find((p) => /December 2026/.test(p.name))!.brawlers).toEqual([77]); });
  it('старое, будущее и разделы без баланса отбрасывает', () => { const d = parse('2026-12-05').map((p) => p.name); expect(d).toHaveLength(2); expect(d.join()).not.toMatch(/March|20th|30/); });
  it('старое обновление без числа не становится сегодняшним', () => {
    const old = ['January', 'March', 'June', 'August', 'October'].map((m) => `== Release Notes ${m} 2026 ==\nBalance changes\nVINCE\n`).join('\n');
    expect(parsePatches(old, 2026, '2026-11-30', N, '2026-11-30')).toEqual([]);
    expect(parsePatches(old, 2026, '2026-11-05', N, '2026-11-05').map((p) => p.name)).toEqual(['Release Notes October 2026']);
  });
  it('дата большого обновления не ползёт при каждом сборе', () => {
    const a = mergePatches([], parse('2026-12-05'), []), b = mergePatches(a, parse('2026-12-09'), []); expect(b.filter((p) => /December/.test(p.name)).map((p) => p.date)).toEqual(['2026-12-05']);
  });
  it('известная дата из knowledge важнее дня обнаружения', () => { const x = mergePatches([], [{ date: '2026-11-30', name: 'Release Notes November 2026', brawlers: [1] }], [{ date: '2026-11-03', name: 'x' }]); expect(x[0]).toMatchObject({ date: '2026-11-03', brawlers: [1] }); });
  it('имя внутри предложения не считается', () => { expect(changedBrawlers('Vince is strong\n* Vince: -5%\n', N)).toEqual([]); expect(changedBrawlers("'''Vince'''\n=== Mr. P ===", N)).toEqual([31, 110]); });
  it('мусор вместо страницы ничего не ломает', () => { expect(parsePatches('<html>', 2026, '2026-11-20', N, '2026-11-20')).toEqual([]); expect(mergePatches([], [], [])).toEqual([]); });
});
describe('стрелки', () => {
  const now = Date.parse('2026-11-30T12:00:00Z'), day = (k: number) => new Date(now - k * 864e5).toISOString().slice(0, 10);
  const make = (up: number, seed = 3) => { let s = seed; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; const out: TrendRow[] = []; for (let i = 0; i < 24000; i++) { const p = Array.from({ length: 12 }, (_, k) => [r(), k]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), a = p.slice(0, 3), b = p.slice(3, 6), d = Math.floor(r() * 14); let q = 0.5; if (d < 7) { if (a.includes(4)) q += up; if (b.includes(4)) q -= up; } out.push({ day: day(d), map: Math.floor(r() * 3), a, b, aWon: r() < q }); } return out; };
  it('находит заложенный рост и падение', () => { const t = trends(make(0.08), 12, 3, now); expect(t.all[4]).toBeGreaterThan(5); expect(t.all.filter((x, i) => x && i !== 4).length).toBeLessThanOrEqual(1); expect(trends(make(-0.08), 12, 3, now).all[4]).toBeLessThan(-5); });
  it('на шуме стрелок нет', () => { let k = 0; for (let s = 1; s <= 8; s++) { const t = trends(make(0, s), 12, 3, now); k += t.all.filter(Boolean).length + t.map.flat().filter(Boolean).length; } expect(k).toBeLessThanOrEqual(1); });
  it('без прошлой недели молчит', () => { const t = trends(make(0.1).filter((r) => (now - Date.parse(r.day)) / 864e5 < 7), 12, 3, now); expect(t.all.every((x) => !x)).toBe(true); expect(t.from).toBe(null); });
});
it('один патч на дату: имя своё, состав из вики', () => expect(uniqueByDate([{ date: '2026-11-11', name: 'A' }, { date: '2026-11-03', name: 'B' }, { date: '2026-11-03', name: 'W', brawlers: [1, 2] }])).toEqual([{ date: '2026-11-03', name: 'B', brawlers: [1, 2] }, { date: '2026-11-11', name: 'A' }]));
