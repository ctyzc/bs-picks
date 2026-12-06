import { apiUrl } from './api-url.ts';
export const API: string = apiUrl(import.meta.env);
export const MODEL_URL: string = import.meta.env.VITE_MODEL ?? 'https://raw.githubusercontent.com/ctyzc/bs-picks/data/model.json';
/** Открытый идентификатор клиента Google для входа (не секрет: он виден в коде любой страницы со входом через Google). Пусто — вход скрыт. */
export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
