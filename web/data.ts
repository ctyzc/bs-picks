import knowledgeText from '../knowledge/brawlers.txt?raw';
import knowledgeEn from '../knowledge/brawlers-en.txt?raw';
import abilitiesRu from '../knowledge/abilities-ru.json';
import buffiesSeed from '../knowledge/buffies.json';
import mapsJson from '../knowledge/maps.json';
import { MAPS_RU, MODES_RU, NAMES } from '../knowledge/names.ts';
import { L, lang } from '../engine/i18n.ts';
import { availOf, readiness, type Profile } from '../engine/account.ts';
import { parseKnowledge, type GameMap } from '../engine/knowledge.ts';
import { entry } from '../engine/search-text.ts';
import { decode, type CatalogItem, type Model, type RawModel } from '../engine/model.ts';
import { MODEL_URL } from './config.ts';

export const KNOW = parseKnowledge(knowledgeText, knowledgeEn);
export const MAPS = mapsJson as unknown as GameMap[];
export const nm = (id: number) => NAMES[id]?.[lang === 'ru' ? 0 : 1] ?? `№${id}`;
export const mapName = (name: string) => (lang === 'ru' ? MAPS_RU[name] ?? name : name);
const MODES_EN: Record<string, string> = { gemGrab: 'Gem Grab', brawlBall: 'Brawl Ball', heist: 'Heist', bounty: 'Bounty', knockout: 'Knockout', hotZone: 'Hot Zone' };
export const modeName = (m: string) => L(MODES_RU[m] ?? m, MODES_EN[m] ?? m);
/** Название гаджета, пассивки или гиперзаряда: русское из вики, английское из API. */
export const abilityName = (it: { id: number; name: string }) => (lang === 'ru' ? (abilitiesRu as Record<string, string>)[it.id] : undefined) ?? title(it.name);
const SEED = new Set(buffiesSeed.ids);
export const ready = (m: Model, p: Profile, id: number, trial: Set<number>) => readiness(p, id, trial, availOf(catalogOf(m, id), SEED, m.buffies, id));
export const img = (id: number) => `https://cdn.brawlify.com/brawlers/borderless/${16_000_000 + id}.png`;
export const brawlerEntries = (ids: number[]) => ids.map((id) => entry(id, ...(NAMES[id] ?? [`№${id}`])));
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
export const dec = (x: number) => (lang === 'ru' ? x.toFixed(1).replace('.', ',') : x.toFixed(1));
export const locale = () => L('ru-RU', 'en-GB');
export const pct = (x: number) => Math.round(x * 100) + '%';
export const pct1 = (x: number) => dec(x * 100) + '%';
/** Логит рядом с 50% в процентные пункты. */
export const pp = (z: number) => { const v = (1 / (1 + Math.exp(-z)) - 0.5) * 100; return (v >= 0 ? '+' : '−') + dec(Math.abs(v)); };
export const num = (n: number) => n.toLocaleString(locale());
export const plural = (n: number, a: string, b: string, c: string) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
