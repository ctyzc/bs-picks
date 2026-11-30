// То, что сбор узнал сам: новые карты и бойцы, сезонность карт, свежесть сборок.
import type { GameMap } from '../engine/knowledge.ts';
import type { Model, RawModel } from '../engine/model.ts';

type Names = Record<number, [ru: string, en: string, alias?: string]>;
export interface Registry { maps: GameMap[]; mapsRu: Record<string, string>; names: Names; abilities: Record<string, string>; remote: Set<number>; blank: Set<number> }
/** Добавляет новое, ничего известного не перезаписывает. Повторный вызов безопасен. */
export function applyExtra(x: RawModel['extra'], r: Registry) {
  for (const m of Object.values(x?.maps ?? {})) {
    if (m.ru) r.mapsRu[m.name] ??= m.ru;
    if (r.maps.some((k) => k.id === m.id)) continue;
    r.maps.push({ id: m.id, name: m.name, mode: m.mode, grid: m.grid ?? [], f: m.f ?? {}, z: m.z ?? {} }); (m.img ? r.remote : r.blank).add(m.id);
  }
  for (const [id, b] of Object.entries(x?.brawlers ?? {})) { r.names[+id] ??= [b.ru ?? b.en, b.en]; for (const [a, n] of Object.entries(b.abilities ?? {})) r.abilities[a] ??= n; }
}
/** Карты текущего сезона: по которым играли в последние дни. Если свежих боёв нет совсем, показываем все. */
export function seasonMaps(maps: GameMap[], model: Pick<Model, 'maps'>): GameMap[] {
  const rec = new Map(model.maps.map((m) => [m.id, m.recent ?? 0])), live = maps.filter((m) => rec.has(m.id)), vals = live.map((m) => rec.get(m.id)!).sort((a, b) => a - b), mid = vals[vals.length >> 1] ?? 0;
  if (mid < 20) return live.length ? live : maps;
  const ok = live.filter((m) => rec.get(m.id)! >= Math.max(20, mid * 0.1));
  return ok.length >= 6 ? ok : live;
}
/** Патч, который изменил бойца после проверки его сборок. */
export const KB_DATE = '2026-11-29';
export const stalePatch = (model: Pick<Model, 'patches'>, id: number) => [...(model.patches ?? [])].reverse().find((p) => p.date > KB_DATE && p.brawlers?.includes(id));
