import { apiUrl } from './api-url.ts';
export const API: string = apiUrl(import.meta.env);
export const MODEL_URL: string = import.meta.env.VITE_MODEL ?? 'https://raw.githubusercontent.com/ctyzc/bs-picks/data/model.json';
