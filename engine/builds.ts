// Сборка под ситуацию. Это расчёт по механике: API не сообщает, что стояло у игроков в бою.
import { L, lang } from './i18n.ts';
import type { Ability, GameMap, Know } from './knowledge.ts';
import type { PlayerBrawler } from './account.ts';
import type { CatalogItem } from './model.ts';

/** Причины выбора: русский текст служит ключом, тест следит, чтобы перевод был у каждой. */
export const WHY_EN: Record<string, string> = { "у врага убийца": "the enemy has an assassin", "у врага убийцы": "the enemy has assassins", "у врага танк": "the enemy has a tank", "у врага танки": "the enemy has tanks", "против танка": "against a tank", "против танков": "against tanks", "нужен урон по танкам": "damage to tanks needed", "урон по сейфу": "safe damage", "убрать стены у метателя": "break the thrower's walls", "на карте много стен": "lots of walls here", "мало укрытий": "little cover here", "открытая карта": "open map", "враги бьют издалека": "enemies hit from range", "длинные линии обстрела": "long lines of fire", "на карте много кустов": "lots of bushes here", "у врага невидимость": "the enemy can go invisible", "на карте есть вода": "there is water here", "держать зону": "holds the zone", "держать центр": "holds mid", "враги стоят кучно": "enemies group up", "долгие размены": "long trades", "усилит союзников": "helps your allies", "у врага много контроля": "the enemy has lots of crowd control", "у врага лечение": "the enemy has healing", "остановить рывки врага": "stops enemy dashes", "замедлить врага": "slows the enemy", "выключить врага вблизи": "shuts down close enemies", "добраться до стрелков": "reaches ranged enemies", "врываться к воротам": "breaks through to the goal", "уйти от убийцы": "escapes an assassin", "смерть дорого стоит": "dying is costly", "выбить мяч": "knocks the ball loose", "оттолкнуть убийцу": "pushes an assassin away", "быстро убить хрупких": "kills fragile enemies fast", "отвлекает стрелков": "distracts ranged enemies", "скорость в броулболе": "speed matters in Brawl Ball", "выдержать урон": "survives damage", "вытащить врага": "pulls an enemy out", "убирать питомцев": "clears pets", "добивать при низком здоровье": "finishes at low health", "пережить первый размен": "survives the first trade", "гаджет здесь решает": "the gadget matters here", "быстрее в кустах, их тут много": "faster in bushes, and there are many", "видеть врага в кустах": "sees enemies in bushes", "быстрее восстанавливаться": "recovers faster", "чаще стрелять": "shoots more often", "чаще супер": "Super more often", "сильнее питомец": "stronger pet", "крепче супер": "tougher Super", "дальше супер": "longer Super", "дольше яд": "longer poison", "замедление после супера": "slow after Super", "дольше невидимость": "longer invisibility", "враги в буре слабее": "weaker enemies in the storm", "липкие лужи": "sticky puddles", "больше птенцов": "more hatchlings", "сильнее лечение": "stronger healing", "сильнее супер": "stronger Super" };
const why = (s: string) => (lang === 'ru' ? s : WHY_EN[s] ?? '');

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
  add('eng', 0.25 * (far + thr) + (m === 'brawlBall' ? 0.2 : 0), m === 'brawlBall' && far + thr < 2 ? 'врываться к воротам' : 'добраться до стрелков');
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

const GEAR_EN: Record<number, string> = { 0: 'Speed', 1: 'Health', 2: 'Damage', 3: 'Vision', 4: 'Shield', 5: 'Reload Speed', 6: 'Super Charge', 7: 'Thicc Head', 8: 'Talk to the Hand', 9: 'Enduring Toxins', 10: 'Sticky Spikes', 11: 'Lingering Smoke', 12: 'Exhausting Storm', 13: 'Sticky Oil', 14: 'Pet Power', 15: 'Quadruplets', 16: 'Super Turret', 17: 'Gadget Cooldown', 18: 'Bat Storm' };
export const gearName = (i: number) => L(GEAR_RU[i] ?? '', GEAR_EN[i] ?? '');

export function build(s: Situation, cat: CatalogItem | undefined, own?: PlayerBrawler | null, title: (it: { id: number; name: string }) => string = (it) => it.name): Build {
  const w = weights(s);
  const choose = (ab: Ability[], names: { id: number; name: string }[] | undefined, have?: { id: number }[]): Choice => {
    const sc = ab.map((a, i) => ({ i, a, ...score(a, w), has: !have || !names?.[i] || have.some((h) => h.id === names[i].id) }));
    sc.sort((x, y) => y.v - x.v);
    const top = sc[0], pick = sc.find((x) => x.has) ?? top;
    const nm = (i: number) => (names?.[i] ? title(names[i]) : `№${i + 1}`);
    return { slot: pick.i, name: nm(pick.i), text: L(pick.a.text, pick.a.en), why: why(pick.why), close: Math.abs(sc[0].v - sc[1].v) < 0.3, owned: pick.has, better: pick !== top ? nm(top.i) : undefined };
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
  const gears = [...ranked.filter(has), ...ranked.filter((i) => !has(i))].slice(0, 2).map((i) => ({ id: i, name: gearName(i), why: why(gv[i][1]), owned: has(i) }));
  const hc = cat?.hyperCharges?.[0];
  return { gadget, star, gears, hyper: hc ? { name: title(hc), owned: !own || !!own.hyperCharges?.length } : null, stale: false };
}
