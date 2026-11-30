import { describe, expect, it } from 'vitest';
import { applyExtra, KB_DATE, seasonMaps, stalePatch, type Registry } from '../web/extra.ts';
import type { GameMap } from '../engine/knowledge.ts';
const M = (id: number): GameMap => ({ id, name: 'm' + id, mode: 'heist', grid: [], f: {}, z: {} });
const reg = (): Registry => ({ maps: [M(1)], mapsRu: { m1: 'Первая' }, names: { 5: ['Спайк', 'Spike'] }, abilities: { a: 'А' }, remote: new Set(), blank: new Set() });
const X = { maps: { 2: { id: 2, name: 'm2', mode: 'bounty', ru: 'Вторая', img: true }, 1: { id: 1, name: 'm1', mode: 'heist', ru: 'НЕ ТО', img: true } }, brawlers: { 112: { en: 'Rey', ru: 'Рэй', abilities: { b: 'Б', a: 'НЕ ТО' } }, 5: { en: 'X', abilities: {} } } };
describe('новое от сбора', () => {
  it('карта без картинки получает заглушку, а не битую ссылку', () => { const r = reg(); applyExtra({ maps: { 7: { id: 7, name: 'm7', mode: 'heist', img: false } }, brawlers: {} }, r); expect([...r.remote]).toEqual([]); expect([...r.blank]).toEqual([7]); });
  it('добавляет, известное не трогает, повтор безопасен', () => {
    const r = reg(); applyExtra(X, r); applyExtra(X, r);
    expect(r.maps.map((m) => m.id)).toEqual([1, 2]); expect([...r.remote]).toEqual([2]); expect(r.mapsRu).toEqual({ m1: 'Первая', m2: 'Вторая' });
    expect(r.names).toEqual({ 5: ['Спайк', 'Spike'], 112: ['Рэй', 'Rey'] }); expect(r.abilities).toEqual({ a: 'А', b: 'Б' });
  });
  it('старая модель без новых полей не ломает сайт', () => { const r = reg(); applyExtra(undefined, r); expect(r.maps).toHaveLength(1); expect(stalePatch({}, 5)).toBe(undefined); });
  it('прошлосезонная карта уходит, текущие остаются', () => {
    const maps = Array.from({ length: 10 }, (_, i) => M(i)), model = { maps: maps.map((m) => ({ ...m, n: 900, recent: m.id === 3 ? 2 : m.id === 4 ? 0 : 700 })) };
    expect(seasonMaps(maps, model).map((m) => m.id)).toEqual([0, 1, 2, 5, 6, 7, 8, 9]);
  });
  it('нет свежих боёв или старая модель — показываем все известные карты', () => {
    const maps = Array.from({ length: 10 }, (_, i) => M(i)); expect(seasonMaps(maps, { maps: maps.map((m) => ({ ...m, n: 9, recent: 0 })) })).toHaveLength(10); expect(seasonMaps(maps, { maps: maps.map((m) => ({ ...m, n: 9 })) })).toHaveLength(10); expect(seasonMaps(maps, { maps: [] })).toHaveLength(10);
  });
  it('пометка «устарела» только после даты проверки и только у изменённых', () => { const p = [{ date: KB_DATE, name: 'a', brawlers: [1] }, { date: '2026-12-20', name: 'b', brawlers: [2] }]; expect(stalePatch({ patches: p }, 1)).toBe(undefined); expect(stalePatch({ patches: p }, 2)?.name).toBe('b'); });
});
