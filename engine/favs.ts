// Свои бойцы на конкретной карте: игрок добавляет их сам, сайт их не выбирает.
export type Favs = Readonly<Record<string, readonly number[]>>;
/** Больше на одной карте не нужно: это ряд «мои», а не второй тир-лист. */
export const MAX_FAVS = 12;
export const favsOn = (f: Favs, map: number): readonly number[] => f[map] ?? [];
/** Добавить или убрать бойца на карте; пустая карта из записи исчезает. */
export function toggleFav(f: Favs, map: number, id: number): Favs {
  const cur = favsOn(f, map), next = cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_FAVS ? cur : [...cur, id];
  const out: Record<string, readonly number[]> = { ...f };
  if (next.length) out[map] = next; else delete out[map];
  return out;
}
/** Что прочитано из браузера или файла: чужое и испорченное отбрасываем. */
export function cleanFavs(x: unknown): Favs {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const out: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(x)) {
    if (!/^\d{1,9}$/.test(k) || !Array.isArray(v)) continue;
    const ids = [...new Set(v.filter((i): i is number => Number.isInteger(i) && i > 0 && i < 10_000))].slice(0, MAX_FAVS);
    if (ids.length) out[k] = ids;
  }
  return out;
}
