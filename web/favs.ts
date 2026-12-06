// Избранные бойцы по картам в этом браузере, общие для всех страниц.
import { useEffect, useState } from 'preact/hooks';
import { cleanFavs, toggleFav as flip, type Favs } from '../engine/favs.ts';
import { store } from './state.ts';
const KEY = 'bs-fav';
let favs: Favs = cleanFavs(store.get<unknown>(KEY, {}));
const subs = new Set<(f: Favs) => void>();
const tell = () => { for (const f of subs) f(favs); };
export function toggleFav(map: number, id: number) { favs = flip(favs, map, id); store.set(KEY, favs); tell(); }
// вторая вкладка не должна затирать избранное первой
if (typeof window !== 'undefined') window.addEventListener('storage', (e: StorageEvent) => { if (e.key === KEY) { favs = cleanFavs(store.get<unknown>(KEY, {})); tell(); } });
export function useFavs(): Favs { const [f, set] = useState(favs); useEffect(() => { subs.add(set); set(favs); return () => { subs.delete(set); }; }, []); return f; }
/** Избранное из аккаунта заменяет здешнее целиком. */
export function replaceFavs(f: Favs) { favs = cleanFavs(f); store.set(KEY, favs); tell(); }
