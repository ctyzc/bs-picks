export type Cls = 'T' | 'A' | 'S' | 'R' | 'C' | 'D' | 'U';
import { L } from './i18n.ts';
export interface Ability { base: number; tags: string[]; text: string; en: string }
export interface Know { id: number; cls: Cls; range: number; traits: Set<string>; sp: Ability[]; g: Ability[] }
const CLS: Record<Cls, [string, string]> = { T: ['танк', 'tank'], A: ['убийца', 'assassin'], S: ['снайпер', 'marksman'], R: ['метатель', 'artillery'], C: ['контроль', 'controller'], D: ['урон', 'damage dealer'], U: ['поддержка', 'support'] };
export const clsName = (c: Cls) => L(...CLS[c]);
const ability = (s: string, en = ''): Ability => { const m = /^(\d) ([a-z,]+): (.+)$/.exec(s.trim()); if (!m) throw new Error('способность: ' + s); return { base: +m[1], tags: m[2].split(','), text: m[3], en }; };
export function parseKnowledge(txt: string, txtEn = ''): Map<number, Know> {
  const EN = new Map(txtEn.split('\n').filter((l) => /^\d/.test(l)).map((l) => { const [id, ...t] = l.split('~'); return [+id, t] as const; }));
  const out = new Map<number, Know>();
  for (const line of txt.split('\n')) {
    if (!/^\d/.test(line)) continue;
    const [id, cls, range, traits, s1, s2, g1, g2] = line.split('~');
    out.set(+id, { id: +id, cls: cls as Cls, range: +range, traits: new Set(traits.split(',')), sp: [ability(s1, EN.get(+id)?.[0]), ability(s2, EN.get(+id)?.[1])], g: [ability(g1, EN.get(+id)?.[2]), ability(g2, EN.get(+id)?.[3])] });
  }
  return out;
}
export interface GameMap { id: number; name: string; mode: string; grid: string[]; zones?: number[][]; f: Record<string, number>; z: Record<string, number> }
