// Личное на карте: три пика и три бана. И личная статистика в аккаунте.
import { ENOUGH, type Cell, type forMap } from '../engine/personal.ts';
import { matchOf, score, type Result } from '../engine/personal.ts';
import type { Model } from '../engine/model.ts';
import { DUEL, duelZ } from '../engine/duel.ts';
import { SKILL, type Skill } from '../engine/skill.ts';
import { L } from '../engine/i18n.ts';
import type { Profile } from '../engine/account.ts';
import { dec, mapName, MAPS, nm, num, pct, plural, pp } from './data.ts';
import { Face } from './parts.tsx';
import type { Stats, Trouble } from './history.ts';

const MAPS_NAME = (id: number) => { const m = MAPS.find((x) => x.id === id); return m ? mapName(m.name) : `№${id}`; };
const rec = (c: Cell) => L(`${c.wins} из ${c.n}`, `${c.wins} of ${c.n}`);
export function ForMe({ data, personal, onBan, onOpen }: { data: ReturnType<typeof forMap>; personal: boolean; onBan?: (id: number) => void; onOpen?: (id: number) => void }) {
  const Row = ({ id, onClick, why }: { id: number; onClick?: () => void; why: preact.ComponentChildren }) => <li><button class="fm" onClick={onClick} disabled={!onClick}><Face id={id} /><span><b>{nm(id)}</b><small>{why}</small></span></button></li>;
  return <section class="forme" aria-label={L('Пики и баны на карте', 'Picks and bans on this map')}>
    <div class="fp"><h3>{personal ? L('Тебе легче победить', 'Easiest wins for you') : L('Сильнее всего здесь', 'Strongest here')}</h3>{data.picks.length ? <ol>{data.picks.map((p) => <Row key={p.id} id={p.id} onClick={onOpen && (() => onOpen(p.id))} why={<>{pp(p.map)} {L('на карте', 'on this map')}{Math.abs(p.acc) >= 0.01 && <>, {pp(p.acc)} {L('прокачка и опыт', 'upgrades and experience')}</>}{p.own && p.own.n >= ENOUGH && <>, {L('твои победы', 'your wins')} {rec(p.own)}</>}</>} />)}</ol> : <p class="wait">{L('Пока некого советовать: мало боёв или нет доступных бойцов.', 'Nothing to suggest yet: few battles or no available brawlers.')}</p>}</div>
    <div class="fb"><h3>{L('Лучше забанить', 'Better to ban')}</h3>{data.bans.length ? <ol>{data.bans.map((b) => <Row key={b.id} id={b.id} onClick={onBan ? () => onBan(b.id) : onOpen && (() => onOpen(b.id))} why={<>{L('сильнее обычного на', 'above average by')} {dec(Math.abs((1 / (1 + Math.exp(-b.threat)) - 0.5) * 100))}%{b.hard && <>, {L('мало хороших ответов', 'few good answers')}</>}{b.vs && b.vs.n >= ENOUGH && b.vs.z < 0 && <>, {L('твои победы против', 'your wins against')}: {rec(b.vs)}</>}</>} />)}</ol> : <p class="wait">{L('Явно опасных нет.', 'No clear threats.')}</p>}</div>
  </section>;
}
const TROUBLE = (t: Trouble): string | null => t === 'full' ? L('Мест для истории сейчас нет: сервер ведёт не больше 100 аккаунтов.', 'No room right now: the server tracks at most 100 accounts.') : t === 'off' ? L('Сервер статистики сейчас не работает. Остальное на сайте работает.', 'The stats server is not working right now. The rest of the site is.') : t === 'foreign' ? L('Эту историю завёл другой браузер, удалить её можно только оттуда. Без визитов она сама удалится через 30 дней.', 'Another browser started this history, only it can delete it. Without visits it is removed in 30 days.') : t === 'net' ? L('Нет связи с сервером статистики.', 'Cannot reach the stats server.') : null;
const few = (c: Cell) => c.n < ENOUGH;
const sort = (m: Map<number, Cell>, by: (a: Cell) => number, min = 1) => [...m].filter(([, c]) => c.n >= min).sort((a, b) => by(b[1]) - by(a[1]));
export function MyStats({ st, mine }: { st: Stats; mine: Profile }) {
  const h = st.all;
  const List = ({ t, r, map, hard }: { t: string; r: [number, Cell][]; map?: boolean; hard?: boolean }) => <section class="plist"><h2>{t}</h2>{r.length ? <ul>{r.map(([id, c]) => <li key={id}><button class="row" disabled>{!map && <Face id={id} />}<b>{map ? MAPS_NAME(id) : nm(id)}</b><span class={hard || c.z < 0 ? 'bad' : 'good'}>{pct(c.wins / c.n)}</span><small>{few(c) ? L('мало боёв', 'few') : L(`${num(c.n)} матчей`, `${num(c.n)}`)}</small></button></li>)}</ul> : <p class="wait">{L('Пока мало боёв.', 'Not enough battles yet.')}</p>}</section>;
  const s = score(st.results, st.battles);
  return <section class="mystats plist"><h2>{L('Моя статистика', 'My stats')}</h2>
    {!st.on ? <><p>{L('Сервер будет раз в 20 минут читать лог твоих боёв и копить историю, чтобы советы учитывали именно твои победы. Хранятся только твой боец, твои урон, убийства и смерти, составы, баны и исход, теги других игроков не хранятся.', 'The server will read your battle log every 20 minutes and build up history so advice reflects your own wins. Only your brawler, your damage, kills and deaths, the line-ups, bans and the result are kept; other players’ tags are not stored.')}</p><button class="act" disabled={st.busy} onClick={() => void st.enable(mine.tag)}>{st.busy ? L('Включаю…', 'Enabling…') : L('Включить', 'Enable')}</button></>
      : <><p>{h.n ? <>{L(`${num(h.n)} ${plural(h.n, 'матч', 'матча', 'матчей')}, побед ${num(h.wins)} (${pct(h.wins / h.n)}).`, `${num(h.n)} matches, ${num(h.wins)} wins (${pct(h.wins / h.n)}).`)}{` ${L('Советы их учитывают: чем больше матчей на бойце, тем сильнее.', 'Advice uses them: the more matches on a brawler, the stronger the effect.')}`}</> : L('Боёв пока нет. После первого рангового матча здесь появятся цифры, проверка раз в 20 минут.', 'No battles yet. Figures appear after your first ranked match; checked every 20 minutes.')}</p>
        {h.n > 0 && <p class="sub">{L(`Урон, убийства и смерти записаны в ${st.battles.filter((b) => b.perf).length} из ${h.n}. В советах пока не учитываются.`, `Damage, kills and deaths are recorded for ${st.battles.filter((b) => b.perf).length} of ${h.n}. Tips do not use them yet.`)}</p>}
        {h.n > 0 && <div class="cols"><List t={L('По картам', 'By map')} r={sort(h.map, (c) => c.n).slice(0, 8)} map /><Grades h={h} /><List t={L('Против кого тяжело', 'Hard to beat')} r={sort(h.foe, (c) => -c.z, ENOUGH).filter(([, c]) => c.z < 0).slice(0, 6)} hard /><List t={L('Против кого легко', 'Easy to beat')} r={sort(h.foe, (c) => c.z, ENOUGH).filter(([, c]) => c.z > 0).slice(0, 6)} /></div>}
        <div class="chips"><button class="act ghost" disabled={st.busy} onClick={() => void st.refresh()}>{L('Обновить', 'Refresh')}</button><button class="act ghost" disabled={st.busy || !st.owner} title={st.owner ? undefined : TROUBLE('foreign')!} onClick={() => void st.disable()}>{L('Выключить и удалить историю', 'Turn off and delete history')}</button></div>
        {!st.owner && <p class="note">{TROUBLE('foreign')}</p>}</>}
    {st.trouble && <p class="err" role="alert">{TROUBLE(st.trouble)}</p>}
    <Scores s={s} /></section>;
}
const GRADE = (g: Skill['grade']) => ({ good: L('хорошо заходит', 'works well'), plain: L('обычно', 'average'), weak: L('слабо, понижен', 'weak, lowered'), bad: L('не предлагаю', 'not suggested') })[g];
const rel = (x: number) => `${x >= 1 ? '+' : '−'}${Math.round(Math.abs(x - 1) * 100)}%`;
/** Мой боец против героев: раскрывается по нажатию. */
function Versus({ h, me }: { h: Stats['all']; me: number }) {
  const r = [...h.duel.seen].filter(([k]) => +k.split(':')[0] === me).map(([k, c]) => ({ foe: +k.split(':')[1], ...c, z: duelZ(h.duel, me, +k.split(':')[1], h.clsOf) })).sort((a, b) => b.n - a.n || a.z - b.z);
  if (!r.length) return null;
  return <details class="versus"><summary>{L('Против кого', 'Against whom')}</summary><ul>{r.slice(0, 40).map((x) => <li key={x.foe}><Face id={x.foe} /><b>{nm(x.foe)}</b><span>{L(`${x.wins} из ${x.n}`, `${x.wins} of ${x.n}`)}</span><small>{x.n < DUEL.show ? L('мало боёв', 'few') : Math.abs(x.z) >= 0.004 ? L(`в советах ${pp(x.z)}`, `in tips ${pp(x.z)}`) : L('в советах 0', 'in tips 0')}</small></li>)}</ul></details>;
}
/** Бойцы игрока: победы, ожидание по составам, ступень, качество игры против среднего. */
function Grades({ h }: { h: Stats['all'] }) {
  const r = [...h.skill].filter(([, s]) => s.n > 0).sort((a, b) => b[1].n - a[1].n || b[1].wins - a[1].wins);
  return <section class="plist grades"><h2>{L('По бойцам', 'By brawler')}</h2>{r.length ? <ul>{r.map(([id, s]) => <li key={id}><Face id={id} /><span><b>{nm(id)}</b><small>{L(`побед ${s.wins} из ${s.n}, по составам и твоему уровню ждали ${dec(s.exp)}`, `${s.wins} of ${s.n} won, expected ${dec(s.exp)} from line-ups and your level`)}</small>{s.perf && <small>{L(`за раунд: урон ${rel(s.perf.dmg)}, убийства ${rel(s.perf.kills)}, смерти ${rel(s.perf.deaths)} к среднему`, `per round: damage ${rel(s.perf.dmg)}, kills ${rel(s.perf.kills)}, deaths ${rel(s.perf.deaths)} vs average`)}</small>}</span><em class={'g-' + s.grade}>{s.n < SKILL.weakN ? L('мало боёв', 'few') : GRADE(s.grade)}</em><Versus h={h} me={id} /></li>)}</ul> : <p class="wait">{L('Пока пусто.', 'Nothing yet.')}</p>}</section>;
}
function Scores({ s }: { s: ReturnType<typeof score> }) {
  const any = s.yes.n + s.no.n; if (!any) return null;
  const line = (t: string, x: { n: number; wins: number; said: number }, said: boolean) => x.n > 0 && <li><b>{t}</b><span>{L(`побед ${x.wins} из ${x.n}`, `${x.wins} of ${x.n} won`)} ({pct(x.wins / x.n)})</span>{said && <small>{L('модель обещала', 'model expected')} {dec(x.said)}</small>}</li>;
  return <section class="scores"><h3>{L('С советами и без', 'With advice and without')}</h3><ul>{line(L('взял бойца из первых пяти советов', 'picked from the top five tips'), s.yes, true)}{line(L('выбрал сам, без совета', 'picked your own'), s.no, true)}{line(L('матчи без сайта', 'matches without the site'), s.off, false)}</ul>{any < 20 && <p class="note">{L('Пока мало матчей, чтобы делать выводы.', 'Too few matches to conclude anything yet.')}</p>}</section>;
}
export type { Result };
/** Вывод одной строкой: чего ждала модель и что с бойцом у игрока теперь. Причину исхода по одному матчу не называем. */
function After({ st, r, model }: { st: Stats; r: Result; model?: Model }) {
  if (!model || !st.hist) return <small>{L(`Прогноз был ${pct(r.win)}.`, `The forecast was ${pct(r.win)}.`)}</small>;
  const b = matchOf(r, st.battles), k = b ? st.hist.skill.get(r.me) : undefined, f = b ? r.them.map((id) => [id, st.hist!.duel.seen.get(`${r.me}:${id}`)] as const).filter(([, c]) => c && c.n >= DUEL.show).sort((x, y) => y[1]!.n - x[1]!.n)[0] : undefined;
  return <small>{L(`Прогноз был ${pct(r.win)}.`, `The forecast was ${pct(r.win)}.`)}{b?.perf && ' ' + L(`Убийств ${b.perf[0]}, смертей ${b.perf[1]}, урон ${num(b.perf[2])}.`, `${b.perf[0]} kills, ${b.perf[1]} deaths, ${num(b.perf[2])} damage.`)}{k && k.n > 0 && ' ' + L(`${nm(r.me)}: побед ${k.wins} из ${k.n}.`, `${nm(r.me)}: ${k.wins} of ${k.n} won.`)}{f && ' ' + L(`Против бойца ${nm(f[0])}: ${f[1]!.wins} из ${f[1]!.n}.`, `Against ${nm(f[0])}: ${f[1]!.wins} of ${f[1]!.n}.`)}</small>;
}
/** После драфта: чем закончился матч. */
export function Outcome({ st, k, model }: { st: Stats; k: string; model?: Model }) {
  const r = st.results.find((x) => x.k === k); if (!r) return null;
  const mark = (won: boolean | null) => st.setResults((l) => l.map((x) => (x.k === k ? { ...x, won, by: won === null ? undefined : ('me' as const) } : x)));
  return <section class="outcome" aria-live="polite">{r.won === null ? <><span>{L('Как закончился матч?', 'How did the match end?')}</span><button class="act win" onClick={() => mark(true)}>{L('Победа', 'Win')}</button><button class="act ghost lose" onClick={() => mark(false)}>{L('Поражение', 'Loss')}</button>{st.on && <small>{L('Или отметится сам, когда бой появится в логе.', 'Or it is marked by itself once the battle shows in your log.')}</small>}</> : <><b class={r.won ? 'good' : 'bad'}>{r.won ? L('Победа', 'Win') : L('Поражение', 'Loss')}</b><span>{r.by === 'log' ? L('бой нашёлся в логе', 'found in your battle log') : L('отмечено', 'marked')}</span><After st={st} r={r} model={model} /><button class="act ghost" onClick={() => mark(null)}>{L('Изменить', 'Change')}</button></>}</section>;
}
