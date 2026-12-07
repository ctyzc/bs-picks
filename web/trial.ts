// Бесплатные бойцы сезона. Обычно берутся из данных боёв; поправить вручную можно только в режиме разработчика (адрес с #dev).
import { store } from './state.ts';

const KEY = 'bs-trial', DEV = 'bs-dev';
/** #dev включает режим разработчика в этом браузере, #nodev выключает. */
export function devMode(): boolean {
  if (typeof location !== 'undefined') {
    if (location.hash === '#dev') store.set(DEV, true);
    if (location.hash === '#nodev') store.set(DEV, false);
  }
  return store.get<boolean>(DEV, false) === true;
}
const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && [...a].sort((x, y) => x - y).every((x, i) => x === [...b].sort((p, q) => p - q)[i]);
/** Ручная правка действует, пока сборщик видит тот же список; с новым сезоном список меняется и правка забывается. */
export function loadTrial(auto: readonly number[]): Set<number> {
  const o = store.get<unknown>(KEY, null) as { base?: unknown; list?: unknown } | null;
  const ok = (x: unknown): x is number[] => Array.isArray(x) && x.every((i) => Number.isInteger(i));
  return new Set(o && ok(o.base) && ok(o.list) && same(o.base, auto) ? o.list : auto);
}
export function saveTrial(auto: readonly number[], list: Set<number>) { store.set(KEY, { base: [...auto], list: [...list] }); }
