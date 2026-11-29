/** Сервер профилей (Cloudflare Worker, папка worker/). */
export const WORKER = 'https://bs-picks-api.ctyzc.workers.dev';
/** Сайт, которому сервер отвечает. Локальный предпросмотр ходит через прокси Vite от его имени. */
export const SITE = 'https://ctyzc.github.io';
/** Какой адрес использовать. Пустая переменная сборки не должна выключать аккаунт. */
export const apiUrl = (env: { VITE_API?: string; DEV?: boolean }): string => env.VITE_API?.trim() || (env.DEV ? '/profile-api' : WORKER);
