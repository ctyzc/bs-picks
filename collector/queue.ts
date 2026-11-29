// Кого смотреть дальше. Доли по рангам держат выборку наверху: без них обход сползает к самым частым рангам.
export type Node = { r: number; seen: number; next: number };
export const tier = (r: number) => (r >= 16 ? 0 : r >= 13 ? 1 : 2); // Легендарный+, Мифический, ниже и неизвестные
const SHARE = [0.5, 0.3, 0.2];
export function pickBatch(known: Map<string, Node>, n: number, now: number): string[] {
  const by: [string, Node][][] = [[], [], []];
  for (const e of known) if (e[1].next <= now) by[tier(e[1].r)].push(e);
  for (const t of by) t.sort((x, y) => y[1].r - x[1].r || y[1].seen - x[1].seen);
  const out: string[] = [];
  by.forEach((t, i) => out.push(...t.splice(0, Math.ceil(n * SHARE[i])).map(([k]) => k)));
  // чего не хватило в одном слое, добираем из следующих, начиная с высокого
  for (const t of by) if (out.length < n) out.push(...t.splice(0, n - out.length).map(([k]) => k));
  return out.slice(0, n);
}
/** Кого хранить между прогонами: высокие ранги не вытесняются более свежими низкими. */
export const keepBest = (known: Map<string, Node>, max: number) => [...known].sort((x, y) => tier(x[1].r) - tier(y[1].r) || y[1].seen - x[1].seen).slice(0, max);
