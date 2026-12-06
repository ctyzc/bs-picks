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
/** Доли списка сверху для ярусов по пикрейту: у пикрейта нет «середины» в 50%, поэтому делим по месту. */
const SHARE = [0.1, 0.3, 0.55, 0.8];

/** Ярус каждого бойца из order(). Сила и % побед: границы 54/52/50/48%. Пикрейт: по месту в списке. */
export function grade<T extends MetaRow>(sorted: T[], sort: Sort, matches: number): Tier[] {
  const at = (k: number) => TIERS[k === -1 ? 4 : k];
  if (sort === 'pick') return sorted.map((_, i) => at(SHARE.findIndex((s) => i < Math.ceil(s * sorted.length))));
  return sorted.map((r) => { const v = valueOf(r, sort, matches); return at(CUTS.findIndex((c) => v >= c)); });
}
