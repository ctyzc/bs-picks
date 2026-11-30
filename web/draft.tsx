import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Advice, BanAdvice, Reason } from '../engine/draft.ts';
import type { Model } from '../engine/model.ts';
import { build } from '../engine/builds.ts';
import { clsName, type GameMap } from '../engine/knowledge.ts';
import type { Profile } from '../engine/account.ts';
import { L, lang } from '../engine/i18n.ts';
import { find } from '../engine/search-text.ts';
import { abilityName, brawlerEntries, catalogOf, dec, KNOW, mapName, MAPS, modeName, nm, pct, pct1, pp, ready } from './data.ts';
import { Face, Icon, MapBoard } from './parts.tsx';
import { BrawlerSearch } from './search.tsx';
import { CoinScreen, MapSearch } from './start.tsx';
import { Stale } from './pages.tsx';
import { Watch } from './watch.tsx';
import { useWatch } from './capture.ts';
import { big, ping } from './sound.ts';
import { Big, type Tip } from './big.tsx';
import { cue, upNext } from '../engine/turn.ts';
import { blocked, nextSlot, pack, shareUrl, stage, store, useDraft, type DraftState, type Slot } from './state.ts';
import type { Ask } from './worker.ts';
import { foeOf, forMap, isBad, upsert, type MyBan } from '../engine/personal.ts';
import { ForMe, Outcome } from './forme.tsx';
import type { Stats } from './history.ts';
import { applyMarks } from '../engine/marks.ts';
import { dropBad } from '../engine/skill.ts';
import { DUEL, sparse, type Duels } from '../engine/duel.ts';
import type { Skill } from '../engine/skill.ts';
import { setMark, useMarks } from './marks.ts';

interface Res { id: number; win: number; turn: string | null; bans?: BanAdvice[]; picks?: Advice[]; threats?: Advice[]; next?: Advice[]; rank?: number; ms: number }
export interface Accounts { mine: Profile | null; mates: (Profile | null)[] }
function useEngine(model: Model, rawModel: unknown, ask: Omit<Ask, 'id'> | null): Res | null {
  const w = useRef<Worker | null>(null), n = useRef(0), [res, set] = useState<Res | null>(null);
  useEffect(() => {
    const k = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    k.onmessage = (e: MessageEvent<Res>) => { if (e.data.id === n.current) set(e.data); };
    k.postMessage({ model: rawModel }); w.current = k;
    return () => k.terminate();
  }, [model]);
  const key = JSON.stringify(ask);
  useEffect(() => { set(null); if (ask) w.current?.postMessage({ ...ask, id: ++n.current }); }, [key, model]);
  return res;
}

let rung = '';
type Dispatch = ReturnType<typeof useDraft>[1];
interface Props { model: Model; raw: unknown; acc: Accounts; trial: Set<number>; st: Stats; openAccount: (() => void) | null }
export function DraftPage(p: Props) { const [s, act] = useDraft(); return <><Watch model={p.model} s={s} act={act} /><Draft {...p} s={s} act={act} /></>; }
function Draft({ model, raw, acc, trial, st: stats, openAccount, s, act }: Props & { s: DraftState; act: Dispatch }) {
  const [auto, setAuto] = useState(() => store.get('bs-auto', true)), [copied, setCopied] = useState(false), [view, setView] = useState<'tips' | 'all'>('tips'), [q, setQ] = useState('');
  const map = MAPS.find((m) => m.id === s.map) ?? null, mi = map ? model.maps.findIndex((m) => m.id === map.id) : -1;
  const w = useWatch(), bigOn = big.use() && w.on === 'on';
  const st = stage(s), slot = nextSlot(s), block = useMemo(() => blocked(s, slot), [s]);
  // зовём один раз на ход и только когда карта и монетка уже прочитаны
  const up = upNext(s, w.unsure);
  const call = s.map !== null && s.coin ? cue(w.seen, { bansDone: s.bansDone, me: s.me, mine: st === 'pick' && up?.side === 'us' && up.i === s.me }) : null, hot = call !== null && !(call.kind === 'ban' && s.bans.slice(0, 3).every((x) => x !== null));
  useEffect(() => { if (call && call.key !== rung) { rung = call.key; void ping(call.kind); } }, [call?.key]);
  useEffect(() => { const t = document.title.replace(/^● /, ''); document.title = (hot ? '● ' : '') + t; return () => { document.title = document.title.replace(/^● /, ''); }; }, [hot]);
  const prof = (i: number | null): Profile | null => (i === null ? null : s.me === i ? acc.mine : acc.mates[[0, 1, 2].filter((x) => x !== s.me).indexOf(i)] ?? null);
  const marks = useMarks();
  const limits = (i: number | null) => { const l = rawLimits(i), self = s.me !== null ? i === s.me : i === null && st === 'ban'; if (!self) return l; const r = applyMarks(model.ids, marks, l.allowed, l.bonus); return acc.mine && stats.hist ? { ...r, allowed: dropBad(r.allowed ?? model.ids.map(() => true), model.ids.map((id) => isBad(stats.hist, id, marks)), new Set([...idx(s.bans), ...idx(s.us), ...idx(s.them)])) } : r; };
  const rawLimits = (i: number | null): { allowed: boolean[] | null; bonus: number[] | null } => {
    const p = i === null && st === 'ban' && s.me === null ? acc.mine : prof(i); if (!p) return { allowed: null, bonus: null };
    const h = p === acc.mine ? stats.hist : null, r = model.ids.map((id) => ready(model, p, id, trial, h));
    return { allowed: r.map((x) => x.playable), bonus: r.map((x) => x.bonus) };
  };
  const pairs = useMemo(() => (acc.mine && stats.hist ? sparse(model, stats.hist.duel, stats.hist.clsOf) : null), [model, acc.mine, stats.hist]);
  const idx = (a: (number | null)[]) => [...new Set(a)].filter((x): x is number => x !== null).map((x) => model.ix.get(x)).filter((x): x is number => x !== undefined);
  const ask = useMemo<Omit<Ask, 'id'> | null>(() => {
    if (!map || mi < 0) return null;
    const free = s.us.indexOf(null), done = st === 'done' && s.me !== null, L = limits(st === 'ban' ? s.me : done ? s.me : slot?.kind === 'us' ? slot.i : null), N = limits(free < 0 ? null : free);
    return { map: mi, phase: st === 'ban' ? 'ban' : 'pick', d: { first: s.first, us: idx(s.us), them: idx(s.them), bans: idx(s.bans) }, allowed: L.allowed, bonus: L.bonus, nextAllowed: N.allowed, nextBonus: N.bonus, duel: st !== 'ban' && s.me !== null && (done || (slot?.kind === 'us' && slot.i === s.me)) ? pairs : null, nextDuel: s.me !== null && free === s.me ? pairs : null, foe: stats.hist ? model.ids.map((id) => foeOf(stats.hist!, id)) : null, check: done ? s.me : null };
  }, [s, map, mi, acc, trial, model, stats.hist, marks]);
  const res = useEngine(model, raw, ask);
  const all = useMemo(() => brawlerEntries(model.ids), [model]);
  const entries = useMemo(() => all.filter((e) => !block.has(e.key)), [all, block]);
  // смена хода возвращает к советам; баны соперника вписывают по сетке, советовать там нечего
  const foeBan = slot?.kind === 'ban' && slot.i >= 3;
  useEffect(() => setView('tips'), [st, slot?.kind]);
  if (!map) return <MapSearch model={model} s={s} act={act} />;
  if (!s.coin) return <CoinScreen map={map} act={act} />;
  // личные пики и баны на карте: свои первые три бана сверху, остальные советы ниже
  const fm = useMemo(() => (st === 'ban' && mi >= 0 && !foeBan && slot ? forMap(model, mi, { marks, ready: acc.mine ? (id) => ready(model, acc.mine!, id, trial, stats.hist) : undefined, hist: stats.hist, d: { first: s.first, us: [], them: [], bans: idx(s.bans) } }) : null), [st, mi, model, s.bans, s.first, slot, foeBan, acc.mine, trial, stats.hist, marks]);
  // законченный драфт запоминаем, чтобы отметить исход
  const key = st === 'done' && s.me !== null ? pack(s) : null;
  useEffect(() => { const rank = res?.rank; if (key && res && rank !== undefined) stats.setResults((l) => upsert(l, { k: key, t: Date.now(), map: s.map!, me: s.us[s.me!]!, us: s.us as number[], them: s.them as number[], win: res.win, advised: rank >= 0 && rank < 5, won: null })); }, [key, res]);
  const rest = res?.bans?.filter((b) => b.threat > 0 && !block.has(model.ids[b.i]) && !fm?.bans.some((x) => x.i === b.i)) ?? [];
  const tips: number[] = foeBan ? [] : fm ? [...fm.bans.map((b: MyBan) => b.id), ...rest.map((b) => model.ids[b.i])] : (res?.bans ?? res?.picks ?? res?.threats ?? []).map((a) => model.ids[a.i]);
  const put = (id: number) => act({ t: 'put', id });
  const mine = s.me !== null ? s.us[s.me] : null, myTurn = slot?.kind === 'us' && slot.i === s.me;
  const heading = slot?.kind === 'ban' ? (slot.i < 3 ? L(`Наш бан ${slot.i + 1} из 3`, `Our ban ${slot.i + 1} of 3`) : L(`Бан соперника ${slot.i - 2} из 3`, `Enemy ban ${slot.i - 2} of 3`)) : st === 'ban' ? L('Баны расставлены', 'Bans are set') : slot?.kind === 'us' ? (myTurn ? L('Твой пик', 'Your pick') : s.me === null ? L('Наш пик', 'Our pick') : L('Пик тиммейта', 'Teammate pick')) : slot?.kind === 'them' ? L('Пик соперника', 'Enemy pick') : L('Драфт готов', 'Draft complete');
  const share = async () => { try { await navigator.clipboard.writeText(shareUrl(s)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { prompt(L('Ссылка на драфт', 'Draft link'), shareUrl(s)); } };
  const lack = (id: number) => { if (!myTurn || !acc.mine) return null; const r = ready(model, acc.mine, id, trial); return r.playable ? null : r.missing[0]; };
  const hidden = model.ids.filter((id) => marks[id] === 'no' && !block.has(id));
  const poor = acc.mine && stats.hist ? model.ids.filter((id) => isBad(stats.hist, id, marks) && marks[id] !== 'no' && !block.has(id) && !res?.picks?.some((a) => model.ids[a.i] === id)) : [];
  const gridIds = gridOrder(model, mi, block, st, q, all);
  const nBans = (a: number, b: number) => s.bans.slice(a, b).filter((x) => x !== null).length;
  const showGrid = view === 'all' || foeBan;
  if (bigOn && st !== 'done') {
    const line = (r: Reason[]) => { const x = [...r].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0]; return x && <Why r={x} model={model} />; };
    const own = st === 'ban' ? foeBan || !slot : slot?.kind === 'them', nextMine = s.me !== null && s.us.indexOf(null) === s.me;
    const bt: Tip[] = st === 'ban'
      ? own ? [] : [...(fm?.bans ?? []), ...rest.map((b) => ({ ...b, id: model.ids[b.i] }))].map((b) => ({ id: b.id, why: <span class="why bad">{L('сильнее обычного на', 'above average by')} {dec(Math.abs((1 / (1 + Math.exp(-b.threat)) - 0.5) * 100))}%</span> }))
      : ((own ? res?.next : res?.picks) ?? []).map((a) => ({ id: model.ids[a.i], win: own ? undefined : a.win, why: line(a.reasons) }));
    const ask4 = st === 'pick' && w.unsure.some((u) => (u.kind === 'us' || u.kind === 'them') && s[u.kind][u.i] === null);
    const title = st === 'pick' && up?.side === 'us' && up.i === s.me ? L('Твой пик', 'Your pick') : ask4 && !up ? L('Кто этот боец?', 'Who is this brawler?') : st === 'ban' ? (own ? L('Баны соперника', 'Enemy bans') : L('Кого банить', 'Who to ban')) : own ? L('Ходит соперник', 'Enemy turn') : myTurn ? L('Твой пик', 'Your pick') : s.me === null ? L('Наш пик', 'Our pick') : L('Пик тиммейта', 'Teammate pick');
    const note = st === 'ban' && own ? L('Наши баны расставлены, жду соперника.', 'Our bans are set, waiting for the enemy.') : own ? (bt.length ? (nextMine ? L('Готовь одного из них', 'Get one of these ready') : L('Следующий наш пик', 'Our next pick')) : undefined) : !res ? L('Считаю…', 'Thinking…') : undefined;
    return <main class="draft bigmode"><Big s={s} hot={hot} title={title} note={ask4 ? L('Сначала назови бойца сверху: от него зависят советы.', 'First name the brawler above: the tips depend on it.') : note} tips={bt}>
      {st === 'pick' && s.me === null && <WhoMe s={s} act={act} />}
      {st === 'pick' && mine !== null && <MyBuild model={model} map={map} s={s} id={mine} prof={acc.mine} />}
      {myTurn && res?.picks?.length === 0 && <p>{L('Советовать некого: все доступные бойцы заняты или отмечены «не предлагать».', 'No tips left: every available brawler is taken or marked “don’t suggest”.')}</p>}
    </Big></main>;
  }
  return <main class={`draft ${st}`}>
    <section class="bar">
      <button class="mapname" onClick={() => act({ t: 'newMap' })} title={L('Выбрать другую карту', 'Choose another map')}><span class={'mode m-' + map.mode} /><b>{mapName(map.name)}</b><small>{modeName(map.mode)}</small></button>
      <div class="tools">
        <button onClick={() => act({ t: 'undo' })} disabled={!s.past.length} aria-label={L('Отменить', 'Undo')} title={L('Отменить (Backspace)', 'Undo (Backspace)')}><Icon d="M9 5 3 10l6 5v-3.5h5a3.5 3.5 0 0 1 0 7h-3v2h3a5.5 5.5 0 0 0 0-11H9Z" /></button>
        <button onClick={() => act({ t: 'reset' })} aria-label={L('Начать заново', 'Start over')} title={L('Начать заново', 'Start over')}><Icon d="M12 4a8 8 0 1 0 7.7 10h-2.1A6 6 0 1 1 12 6c1.7 0 3.2.7 4.2 1.8L13 11h7V4l-2.4 2.4A8 8 0 0 0 12 4Z" /></button>
        <button onClick={share} aria-label={L('Скопировать ссылку на драфт', 'Copy draft link')} title={L('Скопировать ссылку', 'Copy link')}><Icon d={copied ? 'm9 16.2-3.5-3.5L4 14.2 9 19 20 8l-1.5-1.5Z' : 'M18 16a3 3 0 0 0-2 .8L8.9 12.7a3 3 0 0 0 0-1.4L16 7.2A3 3 0 1 0 15 5c0 .2 0 .5.1.7L8 9.8a3 3 0 1 0 0 4.4l7.1 4.2-.1.6a3 3 0 1 0 3-3Z'} /></button>
      </div>
    </section>
    <div class="steps">
      <button class={st === 'ban' ? 'on' : ''} aria-current={st === 'ban' ? 'step' : undefined} onClick={() => st !== 'ban' && act({ t: 'stage', v: 'ban' })}><b>{L('Баны', 'Bans')}</b>
        {st === 'ban' ? <small>{nBans(0, 6)}{L(' из 6', ' of 6')}</small> : <span class="strip">{s.bans.map((id, i) => <>{i === 3 && <i />}{id !== null && <Face key={i} id={id} />}</>)}</span>}</button>
      <button class={st !== 'ban' ? 'on' : ''} aria-current={st !== 'ban' ? 'step' : undefined} onClick={() => st === 'ban' && act({ t: 'stage', v: 'pick' })}><b>{L('Пики', 'Picks')}</b><small>{st === 'ban' ? L('перейти', 'go') : `${[...s.us, ...s.them].filter((x) => x !== null).length}${L(' из 6', ' of 6')}`}</small></button>
    </div>
    {st === 'ban' ? <BanTeam side="us" s={s} slot={slot} act={act} /> : <Team side="us" s={s} slot={slot} act={act} />}
    <section class="center">
      {st !== 'ban' && <div class="odds" aria-live="polite"><span style={{ width: pct(res?.win ?? 0.5) }} /><b>{res ? pct1(res.win) : '…'}</b><small>{st === 'done' ? L('шанс взять матч', 'chance to win the match') : L('прогноз при хороших пиках', 'forecast with good picks')}</small></div>}
      <div class="board-wrap">{st === 'ban' ? <MapBoard map={map} /> : <MapBoard map={map} us={s.us} them={s.them} />}</div>
      <div class="advice">
        {st === 'pick' && s.me === null && <WhoMe s={s} act={act} />}
        {st === 'pick' && mine !== null && !myTurn && <MyBuild model={model} map={map} s={s} id={mine} prof={acc.mine} />}
        <header><h2>{heading}</h2>
          {st === 'pick' && myTurn && !acc.mine && openAccount && <button class="act ghost" onClick={openAccount}>{L('Учесть мою прокачку', 'Use my account')}</button>}
          {st !== 'done' && !foeBan && slot && <div class="tabs" role="tablist"><button role="tab" aria-selected={view === 'tips'} class={view === 'tips' ? 'on' : ''} onClick={() => setView('tips')}>{L('Советы', 'Tips')}</button><button role="tab" aria-selected={view === 'all'} class={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>{L('Все бойцы', 'All brawlers')}</button></div>}
          {st === 'ban' && (foeBan || !slot) && <button class="act next" onClick={() => act({ t: 'stage', v: 'pick' })}>{L('К пикам', 'Go to picks')}</button>}</header>
        {fm && view === 'tips' && st === 'ban' && <><ForMe data={fm} personal={!!acc.mine} onBan={put} /><p class="sub">{L('Ещё кандидаты на бан:', 'More ban candidates:')}</p></>}
        {foeBan && <p class="sub">{L('Впиши, кого забанил соперник. Их баны видны в игре после ваших.', 'Enter the enemy bans. The game shows them after yours.')}</p>}
        {st === 'done' ? <Summary model={model} map={map} s={s} act={act} acc={acc} st={stats} />
          : st === 'ban' && !slot ? <p class="sub">{L('Чтобы поменять бан, нажми на портрет.', 'Tap a portrait to change a ban.')}</p>
          : showGrid ? <ul class="grid">{gridIds.map((id) => { const no = lack(id); return <li key={id}><button class={no ? 'no' : ''} title={no ?? nm(id)} onClick={() => put(id)}><Face id={id} /><small>{nm(id)}</small></button></li>; })}</ul>
          : !res ? <p class="wait">{L('Считаю…', 'Thinking…')}</p>
          : res.bans ? <ol class="recs">{rest.slice(0, fm ? 5 : 8).map((b, k) => <BanRow key={b.i} k={k + (fm?.bans.length ?? 0)} b={b} id={model.ids[b.i]} onClick={() => put(model.ids[b.i])} />)}</ol>
          : res.picks ? <ol class="recs">{res.picks.slice(0, 8).map((a, k) => <PickRow key={a.i} k={k} a={a} model={model} s={s} map={map} build={myTurn} prof={myTurn ? acc.mine : null} duels={myTurn && acc.mine ? stats.hist?.duel : undefined} skill={myTurn && acc.mine ? stats.hist?.skill.get(model.ids[a.i]) : undefined} mark={myTurn ? marks[model.ids[a.i]] ?? null : undefined} onClick={() => put(model.ids[a.i])} />)}</ol>
          : res.threats ? <>
              {res.next && res.next.length > 0 && <p class="ready">{L('Готовь', 'Get ready')}: {res.next.map((a) => nm(model.ids[a.i])).join(', ')}</p>}
              <p class="sub">{L('Сильнее всего у соперника сейчас:', 'Strongest for the enemy right now:')}</p>
              <ol class="recs">{res.threats.slice(0, 6).map((a, k) => <PickRow key={a.i} k={k} a={a} model={model} s={s} map={map} foe onClick={() => put(model.ids[a.i])} />)}</ol></>
          : null}
        {myTurn && view === 'tips' && res?.picks?.length === 0 && <p class="wait">{L('Советовать некого: все доступные бойцы заняты или отмечены «не предлагать».', 'No tips left: every available brawler is taken or marked “don’t suggest”.')}</p>}
        {myTurn && view === 'tips' && hidden.length > 0 && <p class="hid">{L('Не предлагаю', 'Not suggested')}: {hidden.map((id) => <button key={id} onClick={() => setMark(id, undefined)} aria-label={L(`Снова предлагать: ${nm(id)}`, `Suggest again: ${nm(id)}`)}><Face id={id} />{nm(id)} ✕</button>)}</p>}
        {myTurn && view === 'tips' && poor.length > 0 && <p class="hid">{L('Плохо заходят', 'Not working for you')}: {poor.map((id) => { const k = stats.hist!.skill.get(id)!; return <button key={id} onClick={() => setMark(id, 'my')} title={L('Всё равно предлагать: отметить «мой боец»', 'Suggest anyway: mark as “my brawler”')} aria-label={L(`Всё равно предлагать: ${nm(id)}`, `Suggest anyway: ${nm(id)}`)}><Face id={id} />{nm(id)}, {L(`побед ${k.wins} из ${k.n}`, `${k.wins} of ${k.n} won`)}</button>; })}</p>}
        {mi < 0 && <p class="wait">{L('По этой карте пока нет боёв.', 'No battles on this map yet.')}</p>}
      </div>
    </section>
    {st === 'ban' ? <BanTeam side="them" s={s} slot={slot} act={act} /> : <Team side="them" s={s} slot={slot} act={act} />}
    {st !== 'done' && slot && <section class="dock">
      <BrawlerSearch entries={entries} all={all} auto={auto} placeholder={`${heading}${L(': имя бойца', ': brawler name')}`} onPick={put} onQuery={setQ}
        onEmptyEnter={() => st === 'ban' && act({ t: 'stage', v: 'pick' })} onUndo={() => act({ t: 'undo' })} onDigit={(n) => tips[n - 1] !== undefined && put(tips[n - 1])} mark={lack} />
      <label class="auto"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.currentTarget.checked); store.set('bs-auto', e.currentTarget.checked); }} />{L('ставить сразу, если совпал один', 'pick at once on a single match')}</label>
    </section>}
  </main>;
}
/** Сетка всех бойцов: в банах сверху те, кого чаще банят на карте, в пиках — по алфавиту. */
function gridOrder(model: Model, mi: number, block: Set<number>, st: string, q: string, all: ReturnType<typeof brawlerEntries>): number[] {
  const free = model.ids.filter((id) => !block.has(id));
  if (q.trim()) { const hit = new Set(find(all, q, 40).map((h) => h.key)); return free.filter((id) => hit.has(id)); }
  return st === 'ban' && mi >= 0 ? free.sort((a, b) => model.ban[mi][model.ix.get(b)!] - model.ban[mi][model.ix.get(a)!]) : free.sort((a, b) => nm(a).localeCompare(nm(b), lang));
}
function SlotView({ cls, id, on, label, onClick }: { cls: string; id: number | null; on: boolean; label: string; onClick: () => void }) {
  return <button class={`slot ${cls}${on ? ' on' : ''}`} onClick={onClick} aria-label={id === null ? `${label}: ${L('пусто', 'empty')}` : `${label}: ${nm(id)}, ${L('убрать', 'remove')}`} aria-pressed={on}>{id !== null && <Face id={id} />}</button>;
}
function BanTeam({ side, s, slot, act }: { side: 'us' | 'them'; s: DraftState; slot: Slot | null; act: Dispatch }) {
  const base = side === 'us' ? 0 : 3;
  return <section class={'team ' + side} aria-label={side === 'us' ? L('Наши баны', 'Our bans') : L('Баны соперника', 'Enemy bans')}><h3>{side === 'us' ? L('Наши баны', 'Our bans') : L('Баны соперника', 'Enemy bans')}</h3>
    {[0, 1, 2].map((k) => { const i = base + k, id = s.bans[i]; return <div key={i} class="seat">
      <SlotView cls={side} id={id} on={slot?.kind === 'ban' && slot.i === i} label={side === 'us' ? L('Наш бан', 'Our ban') : L('Бан соперника', 'Enemy ban')} onClick={() => (id !== null ? act({ t: 'clear', s: { kind: 'ban', i } }) : act({ t: 'target', s: { kind: 'ban', i } }))} />
      <div class="who"><b>{id !== null ? nm(id) : `${L('Бан', 'Ban')} ${k + 1}`}</b></div></div>; })}
  </section>;
}
function Team({ side, s, slot, act }: { side: 'us' | 'them'; s: DraftState; slot: Slot | null; act: Dispatch }) {
  const order = s.first === side ? [1, 4, 5] : [2, 3, 6];
  return <section class={'team ' + side} aria-label={side === 'us' ? L('Наша команда', 'Our team') : L('Соперник', 'Enemy')}>
    {s[side].map((id, i) => <div key={i} class="seat">
      <SlotView cls={side} id={id} on={slot?.kind === side && slot.i === i} label={side === 'us' ? L('Мы', 'Us') : L('Соперник', 'Enemy')} onClick={() => (id !== null ? act({ t: 'clear', s: { kind: side, i } }) : act({ t: 'target', s: { kind: side, i } }))} />
      <div class="who"><b>{id !== null ? nm(id) : `${L('Пик', 'Pick')} ${order[i]}`}</b>
        {id !== null && KNOW.get(id) && <small>{clsName(KNOW.get(id)!.cls)}</small>}
        {side === 'us' && <button class={'me' + (s.me === i ? ' on' : '')} onClick={() => act({ t: 'me', i: s.me === i ? null : i })} aria-pressed={s.me === i}>{L('Я', 'Me')}</button>}</div>
    </div>)}
  </section>;
}
function WhoMe({ s, act }: { s: DraftState; act: Dispatch }) {
  const order = s.first === 'us' ? [1, 4, 5] : [2, 3, 6];
  return <div class="who-me"><span>{L('Какой пик твой?', 'Which pick is yours?')}</span><div>{[0, 1, 2].map((i) => <button key={i} onClick={() => act({ t: 'me', i })}>{s.us[i] !== null ? <><Face id={s.us[i]!} />{nm(s.us[i]!)}</> : order[i]}</button>)}</div></div>;
}
const myBuild = (model: Model, map: GameMap, s: DraftState, id: number, p: Profile | null) => {
  const k = KNOW.get(id); if (!k) return null;
  return build({ map, mode: map.mode, self: k, foes: ids(s.them), allies: ids(s.us.filter((x) => x !== id)) }, catalogOf(model, id), p?.brawlers.find((x) => x.id === 16_000_000 + id), abilityName);
};
function MyBuild({ model, map, s, id, prof }: { model: Model; map: GameMap; s: DraftState; id: number; prof: Profile | null }) {
  const b = myBuild(model, map, s, id, prof); if (!b) return null;
  return <div class="mybuild"><Face id={id} /><span><b>{b.gadget.name}, {b.star.name}</b><small>{b.gears.map((g) => g.name).join(L(' и ', ' and '))}. {L('Уточнится, когда соперник возьмёт своих.', 'Updates as the enemy picks.')}</small></span></div>;
}
function Why({ r, model }: { r: Reason; model: Model }) {
  if (r.kind === 'safe') return <span class="why good">{L('трудно законтрить', 'hard to counter')}</span>;
  const good = r.delta >= 0, who = r.who !== undefined ? nm(model.ids[r.who]) : '';
  const t = r.kind === 'map' ? `${pp(r.delta)} ${L('на карте', 'on this map')}` : r.kind === 'vs' ? `${pp(r.delta)} ${L('против', 'vs')}: ${who}` : r.kind === 'with' ? `${pp(r.delta)} ${L('вместе', 'with')}: ${who}` : r.kind === 'duel' ? `${pp(r.delta)} ${L('твоя пара', 'your record')}: ${who}` : r.kind === 'risk' ? `${L('боится', 'weak to')}: ${who}` : `${pp(r.delta)} ${L('прокачка и опыт', 'upgrades and experience')}`;
  return <span class={'why ' + (good ? 'good' : 'bad')}>{t}{r.kind === 'map' && r.n !== undefined && r.n < 60 ? L(', боёв мало', ', few battles') : ''}</span>;
}
function PickRow({ a, k, model, s, map, prof, foe, build: withBuild, mark, skill, duels, onClick }: { skill?: Skill; duels?: Duels; mark?: 'my' | 'no' | null; a: Advice; k: number; model: Model; s: DraftState; map: GameMap; prof?: Profile | null; foe?: boolean; build?: boolean; onClick: () => void }) {
  const id = model.ids[a.i], know = KNOW.get(id);
  const top = a.reasons.filter((r) => r.kind === 'map' || r.kind === 'risk' || r.kind === 'safe' || Math.abs(r.delta) >= 0.03);
  top.sort((x, y) => (x.kind === 'map' ? -1 : y.kind === 'map' ? 1 : Math.abs(y.delta) - Math.abs(x.delta)));
  const b = withBuild && k < 3 && know ? myBuild(model, map, s, id, prof ?? null) : null;
  return <li><button class={'rec' + (k === 0 ? ' best' : '') + (foe ? ' foe' : '')} onClick={onClick}>
    <i>{k + 1}</i><Face id={id} /><span class="body"><b>{nm(id)}</b><span class="whys">{mark === 'my' && <span class="why good">{L('твой боец', 'your brawler')}</span>}{skill && skill.n >= 3 && <span class={'why ' + (skill.grade === 'good' ? 'good' : skill.grade === 'plain' ? '' : 'bad')}>{L(`твоих побед ${skill.wins} из ${skill.n}`, `you won ${skill.wins} of ${skill.n}`)}</span>}{duels && s.them.filter((f): f is number => f !== null).map((f) => [f, duels.seen.get(`${id}:${f}`)] as const).filter(([, c]) => c && c.n >= DUEL.show).sort((x, y) => y[1]!.n - x[1]!.n).slice(0, 2).map(([f, c]) => <span key={f} class={'why ' + (c!.wins * 2 < c!.n ? 'bad' : c!.wins * 2 > c!.n ? 'good' : '')}>{L(`ты против ${nm(f)}: ${c!.wins} из ${c!.n}`, `you vs ${nm(f)}: ${c!.wins} of ${c!.n}`)}</span>)}{top.slice(0, 3).map((r, j) => <Why key={j} r={r} model={model} />)}</span>
      {b && <small class="mini">{b.gadget.name}, {b.star.name}</small>}</span><strong>{pct1(foe ? 1 - a.win : a.win)}</strong></button>{mark !== undefined && <button class="mk" title={L('Не предлагать мне этого бойца', 'Don’t suggest this brawler to me')} aria-label={L(`Не предлагать: ${nm(id)}`, `Don’t suggest: ${nm(id)}`)} onClick={() => setMark(id, 'no')}>✕</button>}</li>;
}
function BanRow({ b, k, id, onClick }: { b: BanAdvice; k: number; id: number; onClick: () => void }) {
  return <li><button class={'rec' + (k === 0 ? ' best' : '')} onClick={onClick}><i>{k + 1}</i><Face id={id} /><span class="body"><b>{nm(id)}</b><span class="whys">
    <span class="why bad">{L('сильнее обычного на', 'above average by')} {dec(Math.abs((1 / (1 + Math.exp(-b.threat)) - 0.5) * 100))}%</span>{b.hard && <span class="why bad">{L('мало хороших ответов', 'few good answers')}</span>}{b.banRate > 0.02 && <span class="why">{(b.banRate * 100).toFixed(0)}% {L('всех банов на карте', 'of bans on this map')}</span>}</span></span></button></li>;
}
const ids = (a: (number | null)[]) => a.map((x) => (x === null ? undefined : KNOW.get(x))).filter((k): k is NonNullable<typeof k> => !!k);

function plan(map: GameMap, us: number[]): string {
  const k = us.map((id) => KNOW.get(id)).filter((x): x is NonNullable<typeof x> => !!x); if (k.length < 3) return '';
  const val: Record<string, number> = { C: 3, U: 2.5, S: 2, R: 2, D: 1.5, T: 1, A: 0 };
  const mid = [...k].sort((a, b) => val[b.cls] + b.range * 0.3 - val[a.cls] - a.range * 0.3)[0], rest = k.filter((x) => x !== mid).map((x) => nm(x.id)).join(L(' и ', ' and '));
  const m = nm(mid.id);
  switch (map.mode) {
    case 'gemGrab': return L(`Центр и кристаллы держит ${m}, фланги закрывают ${rest}. С десятью кристаллами отходите назад.`, `${m} holds mid and the gems, ${rest} cover the lanes. Fall back once you have ten gems.`);
    case 'brawlBall': return L(`${m} держит центр, ${rest} давят по краям. Мяч отдавайте только после убийства.`, `${m} holds mid, ${rest} push the sides. Move the ball only after a takedown.`);
    case 'heist': return L(`${m} мешает врагу у прохода, сейф пробивают ${rest}. Не уходите с линии оба сразу.`, `${m} blocks the approach, ${rest} break the safe. Never leave the lane both at once.`);
    case 'bounty': return L(`${m} стоит сзади в центре. ${rest} держат края и не рискуют, когда впереди по звёздам.`, `${m} stays back in mid. ${rest} hold the sides and play safe when ahead on stars.`);
    case 'knockout': return L(`Начинайте издалека: ${m} держит центр. ${rest} ждут первого убийства, потом сжимайте круг.`, `Start from range: ${m} holds mid. ${rest} wait for the first takedown, then close in.`);
    default: return L(`${m} держит зону, ${rest} встречают врага на подходе, не заходя в зону втроём.`, `${m} holds the zone, ${rest} meet the enemy outside it. Never stack all three inside.`);
  }
}
function Summary({ model, map, s, act, acc, st }: { model: Model; map: GameMap; s: DraftState; act: Dispatch; acc: Accounts; st: Stats }) {
  const us = s.us as number[], them = s.them as number[], mi = model.modes.indexOf(map.mode), n = model.n;
  const mat = (i: number, j: number) => { const a = model.ix.get(i), b = model.ix.get(j); if (a === undefined || b === undefined) return 0; const k = a < b ? a * n + b : b * n + a, v = (model.matG[k] + model.matM[mi * n * n + k]) / model.q; return a < b ? v : -v; };
  if (s.me === null) return <div class="summary"><p class="plan">{plan(map, us)}</p><WhoMe s={s} act={act} /><p class="note">{L('Отметь своего бойца, и я покажу твою сборку.', 'Mark your brawler to see your build.')}</p></div>;
  const id = us[s.me], b = myBuild(model, map, s, id, acc.mine), v = them.map((t) => [t, mat(id, t)] as const).sort((x, y) => y[1] - x[1]), hunt = v[0], fear = v[2];
  return <div class="summary"><p class="plan">{plan(map, us)}</p><Outcome st={st} k={pack(s)} model={model} />
    {!b && <p class="note">{L('Боец новый, сборки для него пока нет.', 'New brawler, there is no build for it yet.')}</p>}
    {b && <Stale model={model} id={id} />}
    {b && <article class="kit mine"><Face id={id} /><div><h3>{L('Твоя сборка', 'Your build')}: {nm(id)}</h3>
      <dl><dt>{L('Гаджет', 'Gadget')}</dt><dd><b>{b.gadget.name}</b> {b.gadget.text}{b.gadget.why && <q>{b.gadget.why}</q>}{b.gadget.better && <q class="lack">{L(`лучше подошёл бы ${b.gadget.better}, но он не куплен`, `${b.gadget.better} would fit better, but you don't own it`)}</q>}{b.gadget.close && <q>{L('второй почти не хуже', 'the other one is almost as good')}</q>}</dd>
        <dt>{L('Пассивка', 'Star Power')}</dt><dd><b>{b.star.name}</b> {b.star.text}{b.star.why && <q>{b.star.why}</q>}{b.star.better && <q class="lack">{L(`лучше подошла бы ${b.star.better}, но она не куплена`, `${b.star.better} would fit better, but you don't own it`)}</q>}{b.star.close && <q>{L('вторая почти не хуже', 'the other one is almost as good')}</q>}</dd>
        <dt>{L('Снаряжение', 'Gears')}</dt><dd>{b.gears.map((g, j) => <span key={g.id}>{j ? ', ' : ''}<b>{g.name}</b>{!g.owned && L(' (не куплено)', ' (not owned)')}</span>)}<q>{b.gears[0]?.why}</q></dd></dl>
      <p class="duel">{hunt[1] > 0.03 && <span class="good">{L('Лови', 'Hunt')}: {nm(hunt[0])} ({pp(hunt[1])})</span>}{fear[1] < -0.03 && <span class="bad">{L('Осторожно', 'Beware')}: {nm(fear[0])} ({pp(fear[1])})</span>}</p></div></article>}
    <p class="note">{L('Сборка рассчитана по механике, карте и составам. Какие гаджеты стояли в боях, API не сообщает, поэтому это не статистика побед.', 'The build is computed from mechanics, the map and both teams. The API does not report which gadgets were used, so this is not a win statistic.')}</p><button class="act" onClick={() => act({ t: 'newMap' })}>{L('Новый матч', 'New match')}</button></div>;
}
