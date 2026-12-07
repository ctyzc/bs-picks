import knowledgeText from '../knowledge/brawlers.txt?raw';
import knowledgeEn from '../knowledge/brawlers-en.txt?raw';
import abilitiesRu from '../knowledge/abilities-ru.json';
import buffiesSeed from '../knowledge/buffies.json';
import mapsJson from '../knowledge/maps.json';
import { MAPS_RU, MODES_RU, NAMES } from '../knowledge/names.ts';
import { L, lang, names } from '../engine/i18n.ts';
import { expOf, type Hist } from '../engine/personal.ts';
import { availOf, readiness, type Profile } from '../engine/account.ts';
import { parseKnowledge, type GameMap } from '../engine/knowledge.ts';
import { entry } from '../engine/search-text.ts';
import { decode, type CatalogItem, type Model, type RawModel } from '../engine/model.ts';
import { MODEL_URL } from './config.ts';
import { applyExtra, seasonMaps as season } from './extra.ts';

export const KNOW = parseKnowledge(knowledgeText, knowledgeEn);
export const MAPS = mapsJson as unknown as GameMap[];
const REMOTE = new Set<number>(), BLANK = new Set<number>();
const NO_IMAGE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 690 1050"><rect width="690" height="1050" fill="#262932"/><text x="345" y="560" font-size="120" fill="#5c6270" text-anchor="middle">?</text></svg>');
export const mapUrl = (id: number) => (BLANK.has(id) ? NO_IMAGE : REMOTE.has(id) ? `${MODEL_URL.replace(/\/[^/]*$/, '')}/extra/maps/${id}.png` : `./maps/${id}.png`);
export const seasonMaps = (m: Model) => season(MAPS, m);
/** Изменение за неделю в процентных пунктах: сначала по карте, иначе общее; 0 — нет или случайность. */
export const trendOf = (m: Model, i: number, mi: number | null) => (mi !== null && m.trend?.map[mi]?.[i]) || m.trend?.all[i] || 0;
export const nm = (id: number) => NAMES[id]?.[names === 'ru' ? 0 : 1] ?? `№${id}`;
/** Имя бойца в родительном падеже («опасен для Булла»). Латиница и несклоняемые имена остаются как есть. */
const GEN: Record<string, string> = { 'Мистер П': 'Мистера П', 'Громожабы': 'Громожаб' };
// женские имена на согласную и чужие на -а не склоняются
const KEEP = new Set(['Пэм', 'Мэг', 'Колетт', 'Белль', 'Эмз', 'Джанет', 'Перл', 'Амбер', 'Макс', 'Пайпер', 'Беа']);
export function genitive(name: string): string {
  if (GEN[name]) return GEN[name];
  if (KEEP.has(name)) return name;
  if (/ия$/.test(name)) return name.slice(0, -1) + 'и';
  if (/[гкхжшчщ]а$/.test(name)) return name.slice(0, -1) + 'и';
  if (/а$/.test(name)) return name.slice(0, -1) + 'ы';
  if (/я$/.test(name)) return name.slice(0, -1) + 'и';
  if (/й$/.test(name)) return name.slice(0, -1) + 'я';
  if (/[бвгджзклмнпрстфхцчшщ]$/.test(name)) return name + 'а';
  return name;
}
export const nmOf = (id: number) => (names === 'ru' ? genitive(nm(id)) : nm(id));
export const mapName = (name: string) => (names === 'ru' ? MAPS_RU[name] ?? name : name);
const MODES_EN: Record<string, string> = { gemGrab: 'Gem Grab', brawlBall: 'Brawl Ball', heist: 'Heist', bounty: 'Bounty', knockout: 'Knockout', hotZone: 'Hot Zone' };
export const modeName = (m: string) => (names === 'ru' ? MODES_RU[m] ?? m : MODES_EN[m] ?? m);
/** Название гаджета, пассивки или гиперзаряда: русское из вики, английское из API. */
export const abilityName = (it: { id: number; name: string }) => (names === 'ru' ? (abilitiesRu as Record<string, string>)[it.id] : undefined) ?? title(it.name);
const SEED = new Set(buffiesSeed.ids);
export const ready = (m: Model, p: Profile, id: number, trial: Set<number>, h?: Hist | null) => readiness(p, id, trial, availOf(catalogOf(m, id), SEED, m.buffies, id), h ? (pre) => expOf(h, id, pre) : undefined);
/** Аватарка профиля по номеру из игры, с того же CDN, что и портреты. */
export const avatar = (icon: number) => `https://cdn.brawlify.com/profile-icons/regular/${icon}.png`;
export const img = (id: number) => `https://cdn.brawlify.com/brawlers/borderless/${16_000_000 + id}.png`;
export const brawlerEntries = (ids: number[]) => ids.map((id) => entry(id, ...(NAMES[id] ?? [`№${id}`])));
/** «SPICY DICE» → «Spicy Dice» */
export const title = (s: string) => s.toLowerCase().replace(/(^|[\s\-.:'’(])(\p{L})/gu, (m, a: string, b: string, i: number) => (/['’]/.test(a) && i > 0 ? m : a + b.toUpperCase()));
export let raw: RawModel | null = null;
export async function loadModel(): Promise<Model> {
  const urls = import.meta.env.DEV ? ['./model.json', MODEL_URL] : [MODEL_URL];
  for (const u of urls) {
    try { const r = await fetch(u); if (r.ok) { raw = (await r.json()) as RawModel; applyExtra(raw.extra, { maps: MAPS, mapsRu: MAPS_RU, names: NAMES, abilities: abilitiesRu as Record<string, string>, remote: REMOTE, blank: BLANK }); return decode(raw); } } catch { /* следующий источник */ }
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
