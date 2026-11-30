import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import type { GameMap } from '../engine/knowledge.ts';
import { clean, compose, extract, features, kitFrom, knownTheme, readable, relative, trusted } from '../collector/maptiles.ts';
import { abilitiesRu, mapNameRu } from '../collector/wiki.ts';
const base: GameMap[] = JSON.parse(readFileSync('knowledge/maps.json', 'utf8')), load = (id: number) => PNG.sync.read(readFileSync(`web/public/maps/${id}.png`)), kit = kitFrom(load, base);
describe('новые карты', () => {
  it('эталонные карты читаются и узнаются по теме', () => { for (const m of base) { const p = load(m.id); expect(readable(p) && knownTheme(p), m.name).toBe(true); } });
  it('перерисованная карта читается обратно клетка в клетку', () => {
    for (const m of base.filter((x) => !['hotZone', 'brawlBall'].includes(x.mode))) {
      const p = PNG.sync.read(PNG.sync.write(compose(m.grid, m.mode, kit))); let d = 0;
      clean(extract(p), m.mode).grid.forEach((r, y) => [...r].forEach((v, x) => { if (v !== m.grid[y][x]) d++; }));
      expect(d, m.name).toBeLessThanOrEqual(6);
    }
  });
  it('незнакомую тему не перерисовывает', () => { const p = load(base[0].id); for (let i = 0; i < p.data.length; i += 4) { p.data[i] = 112; p.data[i + 1] = 60; p.data[i + 2] = 76; } expect(knownTheme(p)).toBe(false); });
  it('несимметричному разбору и зонам не верит', () => {
    const f = { wall: 0.1, bush: 0.1 };
    expect(trusted(0, f, 'heist')).toBe(true); expect(trusted(40, f, 'heist')).toBe(false); expect(trusted(0, f, 'hotZone')).toBe(false); expect(trusted(0, { wall: 0.6, bush: 0 }, 'bounty')).toBe(false);
  });
  it('признаки совпадают с эталоном', () => { for (const m of base) { const f = features(m.grid); expect(f.wall).toBeCloseTo(m.f.wall, 2); expect(f.bush).toBeCloseTo(m.f.bush, 2); for (const v of Object.values(relative(f, base))) expect(Math.abs(v)).toBeLessThanOrEqual(1); } });
});
describe('имена из вики', () => {
  it('русское имя карты берётся только со страницы этой карты', () => {
    expect(mapNameRu('Вжух-вжух', '{{Цитата|Вжух-вжух (англ. Double Swoosh) — карта', 'Double Swoosh')).toBe('Вжух-вжух');
    expect(mapNameRu('Подрыв (карта)', '{{Карта|Изображение = Undermine-Map.png|', 'Undermine')).toBe('Подрыв');
    expect(mapNameRu('Другая', 'упоминает Undermine в тексте', 'Undermine')).toBe(null); expect(mapNameRu('X', '(англ. Pit Stop)', "Pit's.Stop")).toBe(null);
  });
  it('способности в порядке игры, без повторов раздела баффи', () => {
    expect(abilitiesRu("===[[Файл:a.png]] '''Гаджет: Раз'''===\n===Гаджет: Два===\n===Звёздная сила: А===\n===Звёздная сила: Б===\n===Гиперзаряд: Г===\n===Гаджет: Раз===")).toEqual({ sp: ['А', 'Б'], g: ['Раз', 'Два'], hc: ['Г'] });
    expect(abilitiesRu('')).toEqual({ sp: [], g: [], hc: [] });
  });
});
