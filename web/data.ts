import knowledgeText from '../knowledge/brawlers.txt?raw';
import mapsJson from '../knowledge/maps.json';
import { MAPS_RU, NAMES } from '../knowledge/names.ts';
import { parseKnowledge, type GameMap } from '../engine/knowledge.ts';
import { entry } from '../engine/search-text.ts';
import { decode, type CatalogItem, type Model, type RawModel } from '../engine/model.ts';
import { MODEL_URL } from './config.ts';

export const KNOW = parseKnowledge(knowledgeText);
export const MAPS = mapsJson as unknown as GameMap[];
export const ru = (id: number) => NAMES[id]?.[0] ?? `№${id}`;
export const en = (id: number) => NAMES[id]?.[1] ?? '';
export const mapRu = (name: string) => MAPS_RU[name] ?? name;
export const img = (id: number) => `https://cdn.brawlify.com/brawlers/borderless/${16_000_000 + id}.png`;
export const brawlerEntries = (ids: number[]) => ids.map((id) => entry(id, ru(id), en(id), NAMES[id]?.[2]));
/** «SPICY DICE» → «Spicy Dice» */
export const title = (s: string) => s.toLowerCase().replace(/(^|[\s\-.:'’(])(\p{L})/gu, (m, a: string, b: string, i: number) => (/['’]/.test(a) && i > 0 ? m : a + b.toUpperCase()));
export let raw: RawModel | null = null;
export async function loadModel(): Promise<Model> {
  const urls = import.meta.env.DEV ? ['./model.json', MODEL_URL] : [MODEL_URL];
  for (const u of urls) {
    try { const r = await fetch(u); if (r.ok) { raw = (await r.json()) as RawModel; return decode(raw); } } catch { /* следующий источник */ }
  }
  throw new Error('нет данных');
}
export const catalogOf = (m: Model, id: number): CatalogItem | undefined => m.catalog?.find((c) => c.id === 16_000_000 + id);
export const pct = (x: number) => Math.round(x * 100) + '%';
export const pct1 = (x: number) => (x * 100).toFixed(1).replace('.', ',') + '%';
/** Логит рядом с 50% в процентные пункты. */
export const pp = (z: number) => { const v = (1 / (1 + Math.exp(-z)) - 0.5) * 100; return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ','); };
export const num = (n: number) => n.toLocaleString('ru-RU');
export const plural = (n: number, a: string, b: string, c: string) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
