// Десять известных ситуаций на настоящей модели: node tools/sanity.ts [путь к model.json]
import { readFileSync } from 'node:fs';
import { decode, marginal, viewFor } from '../engine/model.ts';
import { suggest } from '../engine/draft.ts';
import { parseKnowledge, type GameMap } from '../engine/knowledge.ts';
import { build } from '../engine/builds.ts';
import { NAMES } from '../knowledge/names.ts';
const m = decode(JSON.parse(readFileSync(process.argv[2] ?? 'web/public/model.json', 'utf8')));
const K = parseKnowledge(readFileSync('knowledge/brawlers.txt', 'utf8')), maps: GameMap[] = JSON.parse(readFileSync('knowledge/maps.json', 'utf8'));
const id = (n: string) => +Object.entries(NAMES).find(([, v]) => v[0] === n)![0], x = (n: string) => m.ix.get(id(n))!, nm = (i: number) => NAMES[m.ids[i]][0];
const view = (n: string) => viewFor(m, m.maps.findIndex((q) => q.name === n));
const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length;
const cls = (c: string) => m.ids.map((q, i) => [q, i] as const).filter(([q]) => K.get(q)?.cls === c).map(([, i]) => i);
const str = (map: string, c: string) => { const v = view(map), t = v.pick.reduce((a, b) => a + b, 0), I = cls(c).filter((i) => v.pick[i] >= 20), avg = v.str.reduce((a, s, i) => a + s * v.pick[i], 0) / t; return mean(I.map((i) => v.str[i] - avg)); };
const diff = (c: string, a: string[], b: string[]) => mean(a.map((q) => str(q, c))) - mean(b.map((q) => str(q, c)));
const open = ['Shooting Star', 'Hideout'], bush = ['Undermine', 'Gem Fort', 'Double Swoosh'], walls = ["Belle's Rock", 'Layer Cake'];
const vs = (a: string, b: string) => { const N = m.n, i = x(a), j = x(b); let s = 0, n = 0; m.modes.forEach((_, q) => { n += m.nVs[q * N * N + i * N + j]; }); s = (i < j ? m.matG[i * N + j] : -m.matG[j * N + i]) / m.q; return [s, n] as const; };
const rows: [string, boolean | null, string][] = [];
const t = (name: string, v: number, ok = v > 0) => rows.push([name, ok, v.toFixed(3)]);
// по сырым боям: средняя по бойцам с порогом пиков оставляла на открытых картах одного Болта
const raw = (c: string, ms: string[]) => { let p = 0, w = 0; for (const n of ms) { const k = m.maps.findIndex((q) => q.name === n); for (const i of cls(c)) { p += m.pick[k][i]; w += m.win[k][i]; } } return [w / p, p] as const; };
{ const a = raw('T', bush), b = raw('T', open); rows.push(['1. Танки чаще побеждают на кустовых картах, чем на открытых', a[0] > b[0], `${a[0].toFixed(3)} (${a[1]}) и ${b[0].toFixed(3)} (${b[1]})`]); }
t('2. Снайперы лучше на открытых картах, чем на кустовых', diff('S', open, bush));
t('3. Метатели лучше на картах со стенами, чем на кустовых', diff('R', walls, bush));
t('4. Убийцы лучше на кустовых, чем на открытых', diff('A', bush, open));
for (const [a, b, n] of [['Мортис', 'Тик', '5'], ['Мортис', 'Динамайк', '6'], ['Колетт', 'Фрэнк', '7'], ['Гэйл', 'Эдгар', '8']]) { const [s, c] = vs(a, b); rows.push([`${n}. ${a} против ${b}`, c < 60 ? null : s > 0, `${s.toFixed(3)}, боёв ${c}`]); }
{ const v = view('Hot Potato'); const top = suggest(v, { first: 'us', format: 'snake', us: [], them: [], bans: [] }).slice(0, 6).map((a) => nm(a.i)); rows.push(['9. Ограбление: в советах есть урон по сейфу', top.some((n) => ['Мелоди', 'Биби', 'Нита', 'Кольт', 'Булл', 'Джесси', 'Чак', 'Нори', 'Карл', '8-Бит', 'Эдгар'].includes(n)), top.join(', ')]); }
{ const k = K.get(id('Пэм'))!, M = maps.find((q) => q.name === 'Hideout')!, b = build({ map: M, mode: M.mode, self: k, foes: ['Эль Примо', 'Роза', 'Булл'].map((n) => K.get(id(n))!), allies: [] }, undefined); rows.push(['10. Сборка Пэм против танков: забирать патроны', b.gadget.slot === 1, b.gadget.text]); }
for (const [n, ok, d] of rows) console.log(ok === null ? '?' : ok ? '✓' : '✗', n, '|', d);
const v = view('Shooting Star'); console.log('последний пик против 3 танков на Засухе:', suggest(view('Dry Season'), { first: 'them', format: 'snake', us: [x('Бо'), x('Мелоди')], them: [x('Булл'), x('Роза'), x('Биби')], bans: [] }).slice(0, 5).map((a) => nm(a.i)).join(', '), v ? '' : '', marginal(v, 0, [], []) ? '' : '');
