import { describe, expect, it } from 'vitest';
import { grade, MIN_PICKS, order, valueOf } from '../engine/metasort.ts';

const rows = [
  { id: 1, win: 0.55, wr: 0.48, n: 400 },
  { id: 2, win: 0.51, wr: 0.60, n: 100 },
  { id: 3, win: 0.49, wr: 0.52, n: 900 },
  { id: 4, win: 0.60, wr: 0.70, n: MIN_PICKS - 1 },
];

describe('сортировка меты', () => {
  it('бойцы с малым числом пиков не попадают в список', () => {
    expect(order(rows, 'wr', 1000).map((r) => r.id)).toEqual([2, 3, 1]);
  });
  it('сила, % побед и пикрейт дают свой порядок', () => {
    expect(order(rows, 'str', 1000).map((r) => r.id)).toEqual([1, 2, 3]);
    expect(order(rows, 'pick', 1000).map((r) => r.id)).toEqual([3, 1, 2]);
    expect(valueOf(rows[2], 'pick', 1000)).toBeCloseTo(0.9);
    expect(valueOf(rows[2], 'pick', 0)).toBe(0);
  });
  it('при равном числе выше тот, кого брали чаще', () => {
    const t = [{ id: 1, win: 0.5, wr: 0.5, n: 50 }, { id: 2, win: 0.5, wr: 0.5, n: 80 }];
    expect(order(t, 'wr', 100).map((r) => r.id)).toEqual([2, 1]);
  });
  it('ярусы по силе и % побед идут по границам 54/52/50/48', () => {
    const t = [0.56, 0.53, 0.51, 0.49, 0.4].map((wr, id) => ({ id, win: wr, wr, n: 4000 }));
    expect(grade(t, 'wr', 1000)).toEqual(['S', 'A', 'B', 'C', 'D']);
    expect(grade(t, 'str', 1000)).toEqual(['S', 'A', 'B', 'C', 'D']);
  });
});

describe('порог матчей для S и A', () => {
  it('по силе: меньше 3000 матчей не S, меньше 2000 не A; в других сортировках порога нет', async () => {
    const { grade: g } = await import('../engine/metasort.ts');
    const rows = [{ id: 1, win: 0.6, wr: 0.6, n: 5000 }, { id: 2, win: 0.6, wr: 0.6, n: 2500 }, { id: 3, win: 0.6, wr: 0.6, n: 1500 }, { id: 4, win: 0.53, wr: 0.53, n: 1500 }, { id: 5, win: 0.49, wr: 0.49, n: 100 }];
    expect(g(rows, 'str', 10000)).toEqual(['S', 'A', 'B', 'B', 'C']);
    expect(g(rows, 'wr', 10000)).toEqual(['S', 'S', 'S', 'A', 'C']);
  });
});
