// Сортировка меты на карте: по силе, по доле побед, по пикрейту.

export type Sort = 'str' | 'wr' | 'pick';
export type Tier = 'S' | 'A' | 'B' | 'C' | 'D';
/** win: сила как шанс взять матч; wr: доля побед в матчах с бойцом; n: сколько раз брали. */
export interface MetaRow { id: number; win: number; wr: number; n: number }
/** Меньше пиков: число слишком шумное, боец уходит в «мало данных». */
export const MIN_PICKS = 30;

/** matches: всего матчей на карте; пикрейт = доля матчей, где бойца взяли. */
export const valueOf = (r: MetaRow, sort: Sort, matches: number) =>
  sort === 'str' ? r.win : sort === 'wr' ? r.wr : matches > 0 ? r.n / matches : 0;

/** Бойцы с достаточным числом пиков по убыванию выбранного числа; при равенстве выше тот, кого брали чаще. */
export function order<T extends MetaRow>(rows: T[], sort: Sort, matches: number): T[] {
  return rows.filter((r) => r.n >= MIN_PICKS).sort((a, b) => valueOf(b, sort, matches) - valueOf(a, sort, matches) || b.n - a.n);
}

const CUTS = [0.54, 0.52, 0.5, 0.48];
const TIERS: Tier[] = ['S', 'A', 'B', 'C', 'D'];
/** По силе: в S только бойцы минимум с 3000 матчей на карте, в A минимум с 2000. Меньше — ярусом ниже, сколько бы ни показывала сила. */
export const TIER_MIN = { S: 3000, A: 2000 };
/** Ярус каждого бойца из order() по границам 54/52/50/48%. */
export function grade<T extends MetaRow>(sorted: T[], sort: Sort, matches: number): Tier[] {
  const at = (k: number) => (k === -1 ? 4 : k);
  return sorted.map((r) => {
    let k = at(CUTS.findIndex((c) => valueOf(r, sort, matches) >= c));
    if (sort === 'str') { if (k === 0 && r.n < TIER_MIN.S) k = 1; if (k === 1 && r.n < TIER_MIN.A) k = 2; }
    return TIERS[k];
  });
}
