// Отметки бойцов в этом браузере, общие для всех страниц.
import { useEffect, useState } from 'preact/hooks';
import { cleanMarks, withMark, type Mark, type Marks } from '../engine/marks.ts';
import { store } from './state.ts';
const KEY = 'bs-marks';
let marks: Marks = cleanMarks(store.get<unknown>(KEY, {}));
const subs = new Set<(m: Marks) => void>();
const tell = () => { for (const f of subs) f(marks); };
export function setMark(id: number, v: Mark | undefined) { marks = withMark(marks, id, v); store.set(KEY, marks); tell(); }
// вторая вкладка не должна затирать отметки первой
if (typeof window !== 'undefined') window.addEventListener('storage', (e: StorageEvent) => { if (e.key === KEY) { marks = cleanMarks(store.get<unknown>(KEY, {})); tell(); } });
export function useMarks(): Marks { const [m, set] = useState(marks); useEffect(() => { subs.add(set); set(marks); return () => { subs.delete(set); }; }, []); return m; }
/** Отметки из аккаунта заменяют здешние целиком. */
export function replaceMarks(m: Marks) { marks = cleanMarks(m); store.set(KEY, marks); tell(); }
export const currentMarks = () => marks;
