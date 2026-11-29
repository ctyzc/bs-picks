/** Адрес Cloudflare Worker с профилем игрока. Пусто — аккаунт выключен, остальное работает. */
export const API: string = import.meta.env.VITE_API ?? '';
export const MODEL_URL: string = import.meta.env.VITE_MODEL ?? 'https://raw.githubusercontent.com/ctyzc/bs-picks/data/model.json';
