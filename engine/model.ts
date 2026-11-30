// Загруженная модель и быстрые таблицы для одной карты.
export interface RawModel {
  v: number; built: string; patch?: { date: string; name: string }; q: number; ids: number[]; modes: string[];
  maps: { id: number; name: string; mode: string; n: number; recent?: number }[];
  trend?: { all: number[]; map: number[][]; from: string | null }; patches?: { date: string; name: string; brawlers?: number[] }[];
  str: number[][]; pick: number[][]; win: number[][]; ban: number[][];
  synG: string; synM: string; matG: string; matM: string; nVs: string; nWith: string;
  stat: Record<string, number[]>; extra?: { maps: Record<string, { id: number; name: string; mode: string; ru?: string; img: boolean; grid?: string[]; f?: Record<string, number>; z?: Record<string, number> }>; brawlers: Record<string, { en: string; ru?: string; cls?: string; abilities: Record<string, string> }> };
  trial: number[]; buffies?: Record<string, number[]>; catalog: CatalogItem[] | null;
  info: { sets: number; from: string; to: string; byRank: Record<string, number>; byMode: Record<string, number>;
    test: { n: number; base: { logloss: number; acc: number }; model: { logloss: number; acc: number; pairs: number; syn?: number }; calib: { n: number; said: number; was: number }[] } };
}
export interface CatalogItem { id: number; name: string; starPowers: { id: number; name: string }[]; gadgets: { id: number; name: string }[]; hyperCharges?: { id: number; name: string }[]; gears: { id: number; name: string }[] }

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const i8 = (s: string) => new Int8Array(bytes(s).buffer);
const u16 = (s: string) => new Uint16Array(bytes(s).buffer);

export interface Model extends Omit<RawModel, 'synG' | 'synM' | 'matG' | 'matM' | 'nVs' | 'nWith'> {
  n: number; ix: Map<number, number>; synG: Int8Array; synM: Int8Array; matG: Int8Array; matM: Int8Array; nVs: Uint16Array; nWith: Uint16Array;
}
export function decode(r: RawModel): Model {
  return { ...r, n: r.ids.length, ix: new Map(r.ids.map((id, i) => [id, i])), synG: i8(r.synG), synM: i8(r.synM), matG: i8(r.matG), matM: i8(r.matM), nVs: u16(r.nVs), nWith: u16(r.nWith) };
}
/** Всё для одной карты, развёрнутое в плоские таблицы n×n (логиты). Индексы — внутренние, 0..n−1. */
export interface MapView {
  mapIndex: number; mode: string; n: number; games: number;
  str: Float32Array; syn: Float32Array; mat: Float32Array; pick: number[]; ban: number[]; pop: Float32Array;
}
export function viewFor(m: Model, mapIndex: number): MapView {
  const mi = m.modes.indexOf(m.maps[mapIndex].mode), { n } = m, N = n * n, M = mi * N;
  const syn = new Float32Array(N), mat = new Float32Array(N);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const k = i * n + j, s = (m.synG[k] + m.synM[M + k]) / m.q, t = (m.matG[k] + m.matM[M + k]) / m.q;
    syn[k] = syn[j * n + i] = s; mat[k] = t; mat[j * n + i] = -t;
  }
  const pick = m.pick[mapIndex], total = pick.reduce((a, b) => a + b, 0) || 1;
  return { mapIndex, mode: m.maps[mapIndex].mode, n, games: m.maps[mapIndex].n, str: Float32Array.from(m.str[mapIndex]), syn, mat, pick, ban: m.ban[mapIndex],
    pop: Float32Array.from(pick, (p) => (p + 2) / (total + 2 * n)) };
}
export const sig = (x: number) => 1 / (1 + Math.exp(-x));
/** Преимущество команды A в логитах. Работает и на неполных составах. */
export function value(v: MapView, a: number[], b: number[]): number {
  let z = 0;
  for (let x = 0; x < a.length; x++) { z += v.str[a[x]]; for (let y = x + 1; y < a.length; y++) z += v.syn[a[x] * v.n + a[y]]; for (const j of b) z += v.mat[a[x] * v.n + j]; }
  for (let x = 0; x < b.length; x++) { z -= v.str[b[x]]; for (let y = x + 1; y < b.length; y++) z -= v.syn[b[x] * v.n + b[y]]; }
  return z;
}
export const marginal = (v: MapView, c: number, own: number[], foe: number[]) => {
  let z = v.str[c];
  for (const i of own) z += v.syn[c * v.n + i];
  for (const j of foe) z += v.mat[c * v.n + j];
  return z;
};
