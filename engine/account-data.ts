// Что сайт хранит в аккаунте Google: только настройки сайта. Почты, имени и паролей тут нет.
import { cleanFavs, type Favs } from './favs.ts';
import { cleanMarks, type Marks } from './marks.ts';
import type { Lang } from './i18n.ts';

export interface AccountData {
  /** Тег Brawl Stars без решётки-префикса не бывает: хранится как в профиле, «#ABC». */
  tag: string | null;
  /** Ключ истории боёв: по нему сервер разрешает удалить историю с любого устройства этого аккаунта. */
  key: string | null;
  marks: Marks; favs: Favs; ui: Lang | null; names: Lang | null; trial: number[] | null;
  /** Когда менялось, мс. 0 — в аккаунте ещё ничего не сохраняли. */
  t: number;
}
export const EMPTY: AccountData = { tag: null, key: null, marks: {}, favs: {}, ui: null, names: null, trial: null, t: 0 };
/** Больше настройки сайта не весят; всё, что крупнее, не наше. */
export const MAX_BYTES = 32_000;
const lang = (x: unknown): Lang | null => (x === 'ru' || x === 'en' ? x : null);
/** Всё, что пришло от браузера или из базы: лишнее отбрасываем, испорченное заменяем пустым. */
export function cleanData(x: unknown): AccountData {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { ...EMPTY };
  const o = x as Record<string, unknown>;
  return {
    tag: typeof o.tag === 'string' && /^#[0289PYLQGRJCUV]{3,12}$/.test(o.tag) ? o.tag : null,
    key: typeof o.key === 'string' && /^[0-9a-f]{32}$/.test(o.key) ? o.key : null,
    marks: cleanMarks(o.marks), favs: cleanFavs(o.favs), ui: lang(o.ui), names: lang(o.names),
    trial: Array.isArray(o.trial) ? [...new Set(o.trial.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < 10_000))].slice(0, 30) : null,
    t: typeof o.t === 'number' && Number.isFinite(o.t) && o.t > 0 ? Math.floor(o.t) : 0,
  };
}
