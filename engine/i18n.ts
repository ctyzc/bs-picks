export type Lang = 'ru' | 'en';
export let lang: Lang = 'ru';
export const setLang = (l: Lang) => { lang = l; };
/** Текст на текущем языке. Оба варианта рядом, чтобы ни один не потерялся. */
export const L = (ru: string, en: string): string => (lang === 'ru' ? ru : en);
