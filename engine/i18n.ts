export type Lang = 'ru' | 'en';
export let lang: Lang = 'ru';
export const setLang = (l: Lang) => { lang = l; };
/** Язык игровых названий (бойцы, карты, режимы, способности) отдельно от языка подсказок. */
export let names: Lang = 'ru';
export const setNames = (l: Lang) => { names = l; };
/** Текст на текущем языке. Оба варианта рядом, чтобы ни один не потерялся. */
export const L = (ru: string, en: string): string => (lang === 'ru' ? ru : en);
/** Название языка на нём самом: в переключателе его читают и те, кто другой язык не знает. */
export const NATIVE: Record<Lang, string> = { ru: 'Русский', en: 'English' };
