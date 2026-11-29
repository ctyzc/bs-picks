// Сборка под ситуацию. Это расчёт по механике: API не сообщает, что стояло у игроков в бою.
import type { Ability, GameMap, Know } from './knowledge.ts';
import type { PlayerBrawler } from './account.ts';
import type { CatalogItem } from './model.ts';

export interface Situation { map: GameMap | null; mode: string; foes: Know[]; allies: Know[]; self: Know }
interface W { v: number; why: string }
const cnt = (k: Know[], f: (x: Know) => boolean) => k.filter(f).length;

export function weights(s: Situation): Record<string, W> {
  const z = s.map?.z ?? {}, m = s.mode, F = s.foes;
  const tanks = cnt(F, (k) => k.cls === 'T'), ass = cnt(F, (k) => k.cls === 'A'), far = cnt(F, (k) => k.range >= 3 && k.cls !== 'A'), thr = cnt(F, (k) => k.cls === 'R');
  const heal = cnt(F, (k) => k.traits.has('heal')), ctrl = cnt(F, (k) => ['stun', 'slow', 'control', 'pull', 'kb', 'silence', 'fear'].some((t) => k.traits.has(t)));
  const inv = cnt(F, (k) => k.traits.has('invis')), spawn = cnt(F, (k) => k.traits.has('spawn')), jump = cnt(F, (k) => k.traits.has('dash') || k.traits.has('jump'));
  const pierce = cnt(F, (k) => k.traits.has('pierce') || k.traits.has('area'));
  const p = (x: number | undefined) => Math.max(0, x ?? 0), neg = (x: number | undefined) => Math.max(0, -(x ?? 0));
  const num = (n: number, one: string, many: string) => (n === 1 ? one : many);
  const w: Record<string, W> = {};
  const add = (tag: string, v: number, why: string) => { const c = (w[tag] ??= { v: 0, why: '' }); if (Math.abs(v) > 0.05 && (!c.why || Math.abs(v) > Math.abs(c.v)) && v > 0) c.why = why; c.v += v; };
  add('dive', 0.55 * ass + 0.4 * tanks, ass ? num(ass, 'у врага убийца', 'у врага убийцы') : num(tanks, 'у врага танк', 'у врага танки'));
  add('tank', 0.6 * tanks, num(tanks, 'против танка', 'против танков')); add('dps', 0.25 * tanks, 'нужен урон по танкам');
  add('heist', m === 'heist' ? 1 : -0.1, 'урон по сейфу'); add('dps', m === 'heist' ? 0.5 : 0, 'урон по сейфу');
  add('wb', 0.6 * p(z.wall) - 0.5 * neg(z.wall) + 0.4 * thr, thr ? 'убрать стены у метателя' : 'на карте много стен');
  add('wall', 0.6 * p(z.wall) - 0.35 * neg(z.wall), 'на карте много стен');
  add('cover', 0.5 * neg(z.wall) + 0.15 * far, 'мало укрытий'); add('open', 0.4 * p(z.sight), 'открытая карта');
  add('far', 0.45 * p(z.sight) - 0.25 * neg(z.sight) + 0.12 * far, far >= 2 ? 'враги бьют издалека' : 'длинные линии обстрела');
  add('bush', 0.7 * p(z.bush) - 0.6 * neg(z.bush), 'на карте много кустов'); add('reveal', 0.6 * p(z.bush) - 0.4 * neg(z.bush) + 0.7 * inv, inv ? 'у врага невидимость' : 'на карте много кустов');
  add('water', (s.map?.f.water ?? 0) > 0.02 ? 0.5 : -0.8, 'на карте есть вода');
  add('area', m === 'hotZone' ? 0.6 : m === 'gemGrab' ? 0.35 : 0, m === 'hotZone' ? 'держать зону' : 'держать центр');
  add('group', m === 'hotZone' || m === 'gemGrab' ? 0.35 : 0.05, 'враги стоят кучно'); add('pierce', m === 'hotZone' ? 0.25 : 0.05, 'враги стоят кучно');
  add('heal', (m === 'hotZone' || m === 'gemGrab' ? 0.25 : 0) + (m === 'knockout' ? 0.15 : 0), 'долгие размены');
  add('team', 0.12 * s.allies.length + 0.25 * cnt(s.allies, (k) => k.cls === 'T'), 'усилит союзников');
  add('acc', 0.4 * ctrl, 'у врага много контроля'); add('ah', 0.55 * heal, 'у врага лечение'); add('stun', 0.2 * jump, 'остановить рывки врага'); add('slow', 0.15 * jump + 0.1 * ass, 'замедлить врага');
  add('silence', 0.2 * (tanks + ass), 'выключить врага вблизи'); add('control', 0.2 * (tanks + ass), 'выключить врага вблизи');
  add('eng', 0.25 * (far + thr) + (m === 'brawlBall' ? 0.2 : 0), far + thr >= 2 ? 'добраться до стрелков' : 'врываться к воротам');
  add('esc', 0.35 * ass + (m === 'knockout' || m === 'bounty' ? 0.25 : 0), ass ? 'уйти от убийцы' : 'смерть дорого стоит'); add('kb', (m === 'brawlBall' ? 0.35 : 0) + 0.2 * ass, m === 'brawlBall' ? 'выбить мяч' : 'оттолкнуть убийцу');
  add('burst', 0.12 * cnt(F, (k) => k.cls === 'S' || k.cls === 'R' || k.cls === 'U'), 'быстро убить хрупких'); add('spawn', 0.15 * far - 0.25 * pierce + 0.05, 'отвлекает стрелков');
  add('mob', m === 'brawlBall' ? 0.3 : 0.05, 'скорость в броулболе'); add('shield', 0.1 * (ass + tanks) + 0.08 * far, 'выдержать урон'); add('pull', m === 'gemGrab' || m === 'bounty' || m === 'knockout' ? 0.3 : 0.1, 'вытащить врага');
  if (spawn) add('area', 0.1 * spawn, 'убирать питомцев');
  add('super', 0.1, ''); add('ammo', 0.1, '');
  return w;
}
const score = (a: Ability, w: Record<string, W>) => {
  let v = a.base, best = 0, why = '';
  for (const t of a.tags) { const c = w[t]; if (!c) continue; v += c.v; if (c.v > best && c.why) { best = c.v; why = c.why; } }
  return { v, why };
};
export interface Choice { slot: number; name: string; text: string; why: string; close: boolean; owned: boolean; better?: string }
export interface Build { gadget: Choice; star: Choice; gears: { id: number; name: string; why: string; owned: boolean }[]; hyper: { name: string; owned: boolean } | null; stale: boolean }
export const GEAR_RU: Record<number, string> = { 0: 'Скорость', 1: 'Здоровье', 2: 'Урон', 3: 'Обзор', 4: 'Щит', 5: 'Скорость перезарядки', 6: 'Заряд супера', 7: 'Крепкая голова', 8: 'Длинная рука', 9: 'Стойкий яд', 10: 'Липкие шипы', 11: 'Долгий дым', 12: 'Изматывающая буря', 13: 'Липкое масло', 14: 'Сила питомца', 15: 'Четверня', 16: 'Супертурель', 17: 'Перезарядка гаджета', 18: 'Буря летучих мышей' };

export function build(s: Situation, cat: CatalogItem | undefined, own?: PlayerBrawler | null, title: (n: string) => string = (n) => n): Build {
  const w = weights(s);
  const choose = (ab: Ability[], names: { id: number; name: string }[] | undefined, have?: { id: number }[]): Choice => {
    const sc = ab.map((a, i) => ({ i, a, ...score(a, w), has: !have || !names?.[i] || have.some((h) => h.id === names[i].id) }));
    sc.sort((x, y) => y.v - x.v);
    const top = sc[0], pick = sc.find((x) => x.has) ?? top;
    const nm = (i: number) => title(names?.[i]?.name ?? `№${i + 1}`);
    return { slot: pick.i, name: nm(pick.i), text: pick.a.text, why: pick.why, close: Math.abs(sc[0].v - sc[1].v) < 0.3, owned: pick.has, better: pick !== top ? nm(top.i) : undefined };
  };
  const gadget = choose(s.self.g, cat?.gadgets, own?.gadgets), star = choose(s.self.sp, cat?.starPowers, own?.starPowers);
  const z = s.map?.z ?? {}, me = s.self, F = s.foes;
  const gv: Record<number, [number, string]> = {
    2: [2.2 + (me.cls === 'A' || me.cls === 'D' || me.cls === 'S' ? 0.2 : 0), 'добивать при низком здоровье'],
    4: [2.3 + 0.1 * cnt(F, (k) => k.range >= 3) + (s.mode === 'knockout' || s.mode === 'bounty' ? 0.2 : 0), 'пережить первый размен'],
    17: [1.9 + (me.g[gadget.slot].base >= 3 ? 0.35 : 0), 'гаджет здесь решает'],
    0: [1.3 + 1.1 * Math.max(0, z.bush ?? 0) + (me.cls === 'T' || me.cls === 'A' ? 0.3 : 0), 'быстрее в кустах, их тут много'],
    3: [0.9 + 1.0 * Math.max(0, z.bush ?? 0) + 0.8 * cnt(F, (k) => k.traits.has('invis')), 'видеть врага в кустах'],
    1: [1.4 + (me.traits.has('heal') ? -0.2 : 0.1) + (s.mode === 'hotZone' ? 0.1 : 0), 'быстрее восстанавливаться'],
    5: [2.7, 'чаще стрелять'], 6: [2.2, 'чаще супер'], 14: [me.traits.has('spawn') ? 2.6 : 1.6, 'сильнее питомец'],
    7: [2.0, 'крепче супер'], 8: [2.6, 'дальше супер'], 9: [2.3, 'дольше яд'], 10: [2.1, 'замедление после супера'], 11: [2.2, 'дольше невидимость'], 12: [2.5, 'враги в буре слабее'], 13: [2.1, 'липкие лужи'], 15: [2.3, 'больше птенцов'], 16: [2.2, 'сильнее лечение'], 18: [2.2, 'сильнее супер'],
  };
  const avail = (cat?.gears ?? [0, 1, 2, 3, 4, 17].map((i) => ({ id: 62_000_000 + i, name: '' }))).map((g) => g.id - 62_000_000).filter((i) => gv[i]);
  const has = (i: number) => !own || own.gears.some((g) => g.id === 62_000_000 + i);
  const ranked = avail.sort((x, y) => gv[y][0] - gv[x][0]);
  const gears = [...ranked.filter(has), ...ranked.filter((i) => !has(i))].slice(0, 2).map((i) => ({ id: i, name: GEAR_RU[i], why: gv[i][1], owned: has(i) }));
  const hc = cat?.hyperCharges?.[0];
  return { gadget, star, gears, hyper: hc ? { name: title(hc.name), owned: !own || !!own.hyperCharges?.length } : null, stale: false };
}
