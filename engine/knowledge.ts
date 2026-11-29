export type Cls = 'T' | 'A' | 'S' | 'R' | 'C' | 'D' | 'U';
export interface Ability { base: number; tags: string[]; text: string }
export interface Know { id: number; cls: Cls; range: number; traits: Set<string>; sp: Ability[]; g: Ability[] }
export const CLS_RU: Record<Cls, string> = { T: 'танк', A: 'убийца', S: 'снайпер', R: 'метатель', C: 'контроль', D: 'урон', U: 'поддержка' };
const ability = (s: string): Ability => { const m = /^(\d) ([a-z,]+): (.+)$/.exec(s.trim()); if (!m) throw new Error('способность: ' + s); return { base: +m[1], tags: m[2].split(','), text: m[3] }; };
export function parseKnowledge(txt: string): Map<number, Know> {
  const out = new Map<number, Know>();
  for (const line of txt.split('\n')) {
    if (!/^\d/.test(line)) continue;
    const [id, cls, range, traits, s1, s2, g1, g2] = line.split('~');
    out.set(+id, { id: +id, cls: cls as Cls, range: +range, traits: new Set(traits.split(',')), sp: [ability(s1), ability(s2)], g: [ability(g1), ability(g2)] });
  }
  return out;
}
export interface GameMap { id: number; name: string; mode: string; grid: string[]; zones?: number[][]; f: Record<string, number>; z: Record<string, number> }
