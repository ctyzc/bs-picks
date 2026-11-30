import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { setLang } from '../engine/i18n.ts';
import { build, gearName, GEAR_RU, WHY_EN } from '../engine/builds.ts';
import { parseKnowledge, type GameMap } from '../engine/knowledge.ts';
import { NAMES } from '../knowledge/names.ts';
import abilities from '../knowledge/abilities-ru.json';

const K = parseKnowledge(readFileSync('knowledge/brawlers.txt', 'utf8'), readFileSync('knowledge/brawlers-en.txt', 'utf8'));
const maps: GameMap[] = JSON.parse(readFileSync('knowledge/maps.json', 'utf8'));
const CYR = /[а-яё]/i, LAT = /[a-z]/i;
afterEach(() => setLang('ru'));
describe('перевод', () => {
  it('у каждой способности есть английский текст', () => { for (const k of K.values()) for (const a of [...k.sp, ...k.g]) { expect(a.en, `${k.id}: ${a.text}`).toBeTruthy(); expect(a.en).not.toMatch(CYR); } });
  it('у каждой способности и гиперзаряда есть русское название', () => { const v = Object.values(abilities); expect(v).toHaveLength(109 * 5); for (const x of v) { expect(x).not.toBe(''); if (x !== 'Вау!') expect(x).toMatch(CYR); } });
  it('у каждой причины сборки есть перевод', () => {
    const src = readFileSync('engine/builds.ts', 'utf8'), body = src.slice(src.indexOf('export function weights'));
    const used = new Set([...body.matchAll(/'([^'\n]*[а-яё][^'\n]*)'/gi)].map((m) => m[1]).filter((x) => !Object.values(GEAR_RU).includes(x)));
    for (const x of used) expect(WHY_EN[x], x).toBeTruthy(); for (const x of Object.values(WHY_EN)) expect(x).not.toMatch(CYR);
    expect(used.size).toBeGreaterThan(40);
  });
  it('имена и снаряжение на обоих языках', () => { for (const [ru, en] of Object.values(NAMES)) { expect(en).not.toMatch(CYR); if (ru !== 'R-T') expect(ru).toMatch(CYR); } setLang('en'); for (let i = 0; i <= 18; i++) { expect(gearName(i)).not.toMatch(CYR); expect(gearName(i)).toBeTruthy(); } });
  it('любая сборка на любой карте по-английски без кириллицы, по-русски без латиницы', () => {
    const foes = [11, 10, 15].map((i) => K.get(i)!), allies = [16, 22].map((i) => K.get(i)!);
    for (const l of ['en', 'ru'] as const) { setLang(l); for (const m of maps) for (const self of K.values()) { const b = build({ map: m, mode: m.mode, self, foes, allies }, undefined), t = [b.gadget.text, b.gadget.why, b.star.text, b.star.why, ...b.gears.flatMap((g) => [g.name, g.why])].join(' '); expect(t).not.toMatch(l === 'en' ? CYR : LAT); } }
  });
  it('в интерфейсе нет русского текста мимо перевода', () => {
    for (const f of ['main', 'draft', 'pages', 'start', 'search', 'parts', 'forme', 'watch', 'transfer', 'big']) {
      let s = readFileSync(`web/${f}.tsx`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/[ЁёА-я]*йцукен[а-яё]*/g, '');
      // вырезаем вызовы L(...) с учётом вложенных скобок
      for (let i; (i = s.search(/\bL\(/)) >= 0; ) { let d = 0, j = i + 1; do { if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } while (d > 0 && j < s.length); s = s.slice(0, i) + s.slice(j); }
      s = s.replace(/plural\([^)]*\)[^)]*\)/g, '').replace(/lang === 'ru' \? `[^`]*`/g, '').replace(/\[а-я[^\]]*\]/gi, '').replace(/replace\(\/ё[^)]*\)/g, '');
      expect(s.match(/[^\n]{0,40}[а-яё]{2,}[^\n]{0,40}/i)?.[0] ?? '', f).toBe('');
    }
  });
});
