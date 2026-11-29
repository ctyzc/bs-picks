import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Advice, BanAdvice, Reason } from '../engine/draft.ts';
import type { Model } from '../engine/model.ts';
import { build } from '../engine/builds.ts';
import { CLS_RU, type GameMap } from '../engine/knowledge.ts';
import { readiness, type Profile } from '../engine/account.ts';
import { entry, find } from '../engine/search-text.ts';
import { MODES_RU } from '../knowledge/names.ts';
import { brawlerEntries, catalogOf, en, KNOW, mapRu, MAPS, num, pct, pct1, pp, ru, title } from './data.ts';
import { Face, Icon, MapBoard } from './parts.tsx';
import { BrawlerSearch } from './search.tsx';
import { blocked, nextSlot, shareUrl, stage, store, useDraft, type DraftState, type Slot } from './state.ts';
import type { Ask } from './worker.ts';

interface Res { id: number; win: number; turn: string | null; bans?: BanAdvice[]; picks?: Advice[]; threats?: Advice[]; next?: Advice[]; ms: number }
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

type Dispatch = ReturnType<typeof useDraft>[1];
export function DraftPage({ model, raw, acc, trial, openAccount }: { model: Model; raw: unknown; acc: Accounts; trial: Set<number>; openAccount: (() => void) | null }) {
  const [s, act] = useDraft();
  const [auto, setAuto] = useState(() => store.get('bs-auto', true)), [copied, setCopied] = useState(false), [view, setView] = useState<'tips' | 'all'>('tips'), [q, setQ] = useState('');
  const map = MAPS.find((m) => m.id === s.map) ?? null, mi = map ? model.maps.findIndex((m) => m.id === map.id) : -1;
  const st = stage(s), slot = nextSlot(s), block = useMemo(() => blocked(s, slot), [s]);
  const prof = (i: number | null): Profile | null => (i === null ? null : s.me === i ? acc.mine : acc.mates[[0, 1, 2].filter((x) => x !== s.me).indexOf(i)] ?? null);
  const limits = (i: number | null) => {
    const p = prof(i); if (!p) return { allowed: null, bonus: null };
    const r = model.ids.map((id) => readiness(p, id, trial, !!catalogOf(model, id)?.hyperCharges?.length));
    return { allowed: r.map((x) => x.playable), bonus: r.map((x) => x.bonus) };
  };
  const idx = (a: (number | null)[]) => [...new Set(a)].filter((x): x is number => x !== null).map((x) => model.ix.get(x)).filter((x): x is number => x !== undefined);
  const ask = useMemo<Omit<Ask, 'id'> | null>(() => {
    if (!map || mi < 0) return null;
    const free = s.us.indexOf(null), L = limits(st === 'ban' ? s.me : slot?.kind === 'us' ? slot.i : null), N = limits(free < 0 ? null : free);
    return { map: mi, phase: st === 'ban' ? 'ban' : 'pick', d: { first: s.first, us: idx(s.us), them: idx(s.them), bans: idx(s.bans) }, allowed: L.allowed, bonus: L.bonus, nextAllowed: N.allowed, nextBonus: N.bonus };
  }, [s, map, mi, acc, trial, model]);
  const res = useEngine(model, raw, ask);
  const all = useMemo(() => brawlerEntries(model.ids), [model]);
  const entries = useMemo(() => all.filter((e) => !block.has(e.key)), [all, block]);
  // смена хода возвращает к советам; баны соперника вписывают по сетке, советовать там нечего
  const foeBan = slot?.kind === 'ban' && slot.i >= 3;
  useEffect(() => setView('tips'), [st, slot?.kind]);
  if (!map) return <MapPick model={model} s={s} act={act} />;
  const tips = (foeBan ? [] : res?.bans ?? res?.picks ?? res?.threats ?? []).map((a) => model.ids[a.i]);
  const put = (id: number) => act({ t: 'put', id });
  const mine = s.me !== null ? s.us[s.me] : null, myTurn = slot?.kind === 'us' && slot.i === s.me;
  const heading = slot?.kind === 'ban' ? (slot.i < 3 ? `Наш бан ${slot.i + 1} из 3` : `Бан соперника ${slot.i - 2} из 3`) : st === 'ban' ? 'Баны расставлены' : slot?.kind === 'us' ? (myTurn ? 'Твой пик' : s.me === null ? 'Наш пик' : 'Пик тиммейта') : slot?.kind === 'them' ? 'Пик соперника' : 'Драфт готов';
  const share = async () => { try { await navigator.clipboard.writeText(shareUrl(s)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { prompt('Ссылка на драфт', shareUrl(s)); } };
  const lack = (id: number) => { if (!myTurn || !acc.mine) return null; const r = readiness(acc.mine, id, trial); return r.playable ? null : r.missing[0]; };
  const gridIds = gridOrder(model, mi, block, st, q, all);
  const nBans = (a: number, b: number) => s.bans.slice(a, b).filter((x) => x !== null).length;
  const showGrid = view === 'all' || foeBan;
  return <main class={`draft ${st}`}>
    <section class="bar">
      <button class="mapname" onClick={() => act({ t: 'newMap' })} title="Выбрать другую карту"><span class={'mode m-' + map.mode} /><b>{mapRu(map.name)}</b><small>{MODES_RU[map.mode]}</small></button>
      <div class="tools">
        <button onClick={() => act({ t: 'undo' })} disabled={!s.past.length} aria-label="Отменить" title="Отменить (Backspace)"><Icon d="M9 5 3 10l6 5v-3.5h5a3.5 3.5 0 0 1 0 7h-3v2h3a5.5 5.5 0 0 0 0-11H9Z" /></button>
        <button onClick={() => act({ t: 'reset' })} aria-label="Начать заново" title="Начать заново"><Icon d="M12 4a8 8 0 1 0 7.7 10h-2.1A6 6 0 1 1 12 6c1.7 0 3.2.7 4.2 1.8L13 11h7V4l-2.4 2.4A8 8 0 0 0 12 4Z" /></button>
        <button onClick={share} aria-label="Скопировать ссылку на драфт" title="Скопировать ссылку"><Icon d={copied ? 'm9 16.2-3.5-3.5L4 14.2 9 19 20 8l-1.5-1.5Z' : 'M18 16a3 3 0 0 0-2 .8L8.9 12.7a3 3 0 0 0 0-1.4L16 7.2A3 3 0 1 0 15 5c0 .2 0 .5.1.7L8 9.8a3 3 0 1 0 0 4.4l7.1 4.2-.1.6a3 3 0 1 0 3-3Z'} /></button>
      </div>
    </section>
    <div class="steps">
      <button class={st === 'ban' ? 'on' : ''} aria-current={st === 'ban' ? 'step' : undefined} onClick={() => st !== 'ban' && act({ t: 'stage', v: 'ban' })}><b>Баны</b>
        {st === 'ban' ? <small>{nBans(0, 6)} из 6</small> : <span class="strip">{s.bans.map((id, i) => <>{i === 3 && <i />}{id !== null && <Face key={i} id={id} />}</>)}</span>}</button>
      <button class={st !== 'ban' ? 'on' : ''} aria-current={st !== 'ban' ? 'step' : undefined} onClick={() => st === 'ban' && act({ t: 'stage', v: 'pick' })}><b>Пики</b><small>{st === 'ban' ? 'перейти' : `${[...s.us, ...s.them].filter((x) => x !== null).length} из 6`}</small></button>
    </div>
    {st === 'ban' ? <BanTeam side="us" s={s} slot={slot} act={act} /> : <Team side="us" s={s} slot={slot} act={act} />}
    <section class="center">
      {st !== 'ban' && <div class="odds" aria-live="polite"><span style={{ width: pct(res?.win ?? 0.5) }} /><b>{res ? pct1(res.win) : '…'}</b><small>{st === 'done' ? 'шанс взять матч' : 'прогноз при хороших пиках'}</small></div>}
      <div class="board-wrap">{st === 'ban' ? <MapBoard map={map} /> : <MapBoard map={map} us={s.us} them={s.them} />}</div>
      <div class="advice">
        {st === 'pick' && s.me === null && <WhoMe s={s} act={act} />}
        {st === 'pick' && mine !== null && !myTurn && <MyBuild model={model} map={map} s={s} id={mine} prof={acc.mine} />}
        <header><h2>{heading}</h2>
          {st === 'pick' && myTurn && !acc.mine && openAccount && <button class="act ghost" onClick={openAccount}>Учесть мою прокачку</button>}
          {st !== 'done' && !foeBan && slot && <div class="tabs" role="tablist"><button role="tab" aria-selected={view === 'tips'} class={view === 'tips' ? 'on' : ''} onClick={() => setView('tips')}>Советы</button><button role="tab" aria-selected={view === 'all'} class={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>Все бойцы</button></div>}
          {st === 'ban' && (foeBan || !slot) && <button class="act next" onClick={() => act({ t: 'stage', v: 'pick' })}>К пикам</button>}</header>
        {foeBan && <p class="sub">Впиши, кого забанил соперник. Их баны видны в игре после ваших.</p>}
        {st === 'done' ? <Summary model={model} map={map} s={s} act={act} acc={acc} />
          : st === 'ban' && !slot ? <p class="sub">Чтобы поменять бан, нажми на портрет.</p>
          : showGrid ? <ul class="grid">{gridIds.map((id) => { const no = lack(id); return <li key={id}><button class={no ? 'no' : ''} title={no ?? ru(id)} onClick={() => put(id)}><Face id={id} /><small>{ru(id)}</small></button></li>; })}</ul>
          : !res ? <p class="wait">Считаю…</p>
          : res.bans ? <ol class="recs">{res.bans.filter((b) => b.threat > 0 && !block.has(model.ids[b.i])).slice(0, 8).map((b, k) => <BanRow key={b.i} k={k} b={b} id={model.ids[b.i]} onClick={() => put(model.ids[b.i])} />)}</ol>
          : res.picks ? <ol class="recs">{res.picks.slice(0, 8).map((a, k) => <PickRow key={a.i} k={k} a={a} model={model} s={s} map={map} build={myTurn} prof={myTurn ? acc.mine : null} onClick={() => put(model.ids[a.i])} />)}</ol>
          : res.threats ? <>
              {res.next && res.next.length > 0 && <p class="ready">Готовь: {res.next.map((a) => ru(model.ids[a.i])).join(', ')}</p>}
              <p class="sub">Сильнее всего у соперника сейчас:</p>
              <ol class="recs">{res.threats.slice(0, 6).map((a, k) => <PickRow key={a.i} k={k} a={a} model={model} s={s} map={map} foe onClick={() => put(model.ids[a.i])} />)}</ol></>
          : null}
        {mi < 0 && <p class="wait">По этой карте пока нет боёв.</p>}
      </div>
    </section>
    {st === 'ban' ? <BanTeam side="them" s={s} slot={slot} act={act} /> : <Team side="them" s={s} slot={slot} act={act} />}
    {st !== 'done' && slot && <section class="dock">
      <BrawlerSearch entries={entries} all={all} auto={auto} placeholder={`${heading}: имя бойца`} onPick={put} onQuery={setQ}
        onEmptyEnter={() => st === 'ban' && act({ t: 'stage', v: 'pick' })} onUndo={() => act({ t: 'undo' })} onDigit={(n) => tips[n - 1] !== undefined && put(tips[n - 1])} mark={lack} />
      <label class="auto"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.currentTarget.checked); store.set('bs-auto', e.currentTarget.checked); }} />ставить сразу, если совпал один</label>
    </section>}
  </main>;
}
/** Сетка всех бойцов: в банах сверху те, кого чаще банят на карте, в пиках — по алфавиту. */
function gridOrder(model: Model, mi: number, block: Set<number>, st: string, q: string, all: ReturnType<typeof brawlerEntries>): number[] {
  const free = model.ids.filter((id) => !block.has(id));
  if (q.trim()) { const hit = new Set(find(all, q, 40).map((h) => h.key)); return free.filter((id) => hit.has(id)); }
  return st === 'ban' && mi >= 0 ? free.sort((a, b) => model.ban[mi][model.ix.get(b)!] - model.ban[mi][model.ix.get(a)!]) : free.sort((a, b) => ru(a).localeCompare(ru(b), 'ru'));
}
function SlotView({ cls, id, on, label, onClick }: { cls: string; id: number | null; on: boolean; label: string; onClick: () => void }) {
  return <button class={`slot ${cls}${on ? ' on' : ''}`} onClick={onClick} aria-label={id === null ? `${label}: пусто` : `${label}: ${ru(id)}, убрать`} aria-pressed={on}>{id !== null && <Face id={id} />}</button>;
}
function BanTeam({ side, s, slot, act }: { side: 'us' | 'them'; s: DraftState; slot: Slot | null; act: Dispatch }) {
  const base = side === 'us' ? 0 : 3;
  return <section class={'team ' + side} aria-label={side === 'us' ? 'Наши баны' : 'Баны соперника'}><h3>{side === 'us' ? 'Наши баны' : 'Баны соперника'}</h3>
    {[0, 1, 2].map((k) => { const i = base + k, id = s.bans[i]; return <div key={i} class="seat">
      <SlotView cls={side} id={id} on={slot?.kind === 'ban' && slot.i === i} label={side === 'us' ? 'Наш бан' : 'Бан соперника'} onClick={() => (id !== null ? act({ t: 'clear', s: { kind: 'ban', i } }) : act({ t: 'target', s: { kind: 'ban', i } }))} />
      <div class="who"><b>{id !== null ? ru(id) : `Бан ${k + 1}`}</b></div></div>; })}
  </section>;
}
function Team({ side, s, slot, act }: { side: 'us' | 'them'; s: DraftState; slot: Slot | null; act: Dispatch }) {
  const order = s.first === side ? [1, 4, 5] : [2, 3, 6];
  return <section class={'team ' + side} aria-label={side === 'us' ? 'Наша команда' : 'Соперник'}>
    {s[side].map((id, i) => <div key={i} class="seat">
      <SlotView cls={side} id={id} on={slot?.kind === side && slot.i === i} label={side === 'us' ? 'Мы' : 'Соперник'} onClick={() => (id !== null ? act({ t: 'clear', s: { kind: side, i } }) : act({ t: 'target', s: { kind: side, i } }))} />
      <div class="who"><b>{id !== null ? ru(id) : `Пик ${order[i]}`}</b>
        {id !== null && KNOW.get(id) && <small>{CLS_RU[KNOW.get(id)!.cls]}</small>}
        {side === 'us' && <button class={'me' + (s.me === i ? ' on' : '')} onClick={() => act({ t: 'me', i: s.me === i ? null : i })} aria-pressed={s.me === i}>Я</button>}</div>
    </div>)}
  </section>;
}
function WhoMe({ s, act }: { s: DraftState; act: Dispatch }) {
  const order = s.first === 'us' ? [1, 4, 5] : [2, 3, 6];
  return <div class="who-me"><span>Какой пик твой?</span><div>{[0, 1, 2].map((i) => <button key={i} onClick={() => act({ t: 'me', i })}>{s.us[i] !== null ? <><Face id={s.us[i]!} />{ru(s.us[i]!)}</> : order[i]}</button>)}</div></div>;
}
const myBuild = (model: Model, map: GameMap, s: DraftState, id: number, p: Profile | null) => {
  const k = KNOW.get(id); if (!k) return null;
  return build({ map, mode: map.mode, self: k, foes: ids(s.them), allies: ids(s.us.filter((x) => x !== id)) }, catalogOf(model, id), p?.brawlers.find((x) => x.id === 16_000_000 + id), title);
};
function MyBuild({ model, map, s, id, prof }: { model: Model; map: GameMap; s: DraftState; id: number; prof: Profile | null }) {
  const b = myBuild(model, map, s, id, prof); if (!b) return null;
  return <div class="mybuild"><Face id={id} /><span><b>{b.gadget.name}, {b.star.name}</b><small>{b.gears.map((g) => g.name).join(' и ')}. Уточнится, когда соперник возьмёт своих.</small></span></div>;
}
function Why({ r, model }: { r: Reason; model: Model }) {
  if (r.kind === 'safe') return <span class="why good">трудно законтрить</span>;
  const good = r.delta >= 0, who = r.who !== undefined ? ru(model.ids[r.who]) : '';
  const t = r.kind === 'map' ? `${pp(r.delta)} на карте` : r.kind === 'vs' ? `${pp(r.delta)} против: ${who}` : r.kind === 'with' ? `${pp(r.delta)} вместе: ${who}` : r.kind === 'risk' ? `боится: ${who}` : `${pp(r.delta)} прокачка`;
  return <span class={'why ' + (good ? 'good' : 'bad')}>{t}{r.kind === 'map' && r.n !== undefined && r.n < 60 ? ', боёв мало' : ''}</span>;
}
function PickRow({ a, k, model, s, map, prof, foe, build: withBuild, onClick }: { a: Advice; k: number; model: Model; s: DraftState; map: GameMap; prof?: Profile | null; foe?: boolean; build?: boolean; onClick: () => void }) {
  const id = model.ids[a.i], know = KNOW.get(id);
  const top = a.reasons.filter((r) => r.kind === 'map' || r.kind === 'risk' || r.kind === 'safe' || Math.abs(r.delta) >= 0.03);
  top.sort((x, y) => (x.kind === 'map' ? -1 : y.kind === 'map' ? 1 : Math.abs(y.delta) - Math.abs(x.delta)));
  const b = withBuild && k < 3 && know ? myBuild(model, map, s, id, prof ?? null) : null;
  return <li><button class={'rec' + (k === 0 ? ' best' : '') + (foe ? ' foe' : '')} onClick={onClick}>
    <i>{k + 1}</i><Face id={id} /><span class="body"><b>{ru(id)}</b><span class="whys">{top.slice(0, 3).map((r, j) => <Why key={j} r={r} model={model} />)}</span>
      {b && <small class="mini">{b.gadget.name}, {b.star.name}</small>}</span><strong>{pct1(foe ? 1 - a.win : a.win)}</strong></button></li>;
}
function BanRow({ b, k, id, onClick }: { b: BanAdvice; k: number; id: number; onClick: () => void }) {
  return <li><button class={'rec' + (k === 0 ? ' best' : '')} onClick={onClick}><i>{k + 1}</i><Face id={id} /><span class="body"><b>{ru(id)}</b><span class="whys">
    <span class="why bad">сильнее обычного на {Math.abs((1 / (1 + Math.exp(-b.threat)) - 0.5) * 100).toFixed(1).replace('.', ',')}%</span>{b.hard && <span class="why bad">мало хороших ответов</span>}{b.banRate > 0.02 && <span class="why">{(b.banRate * 100).toFixed(0)}% всех банов на карте</span>}</span></span></button></li>;
}
const ids = (a: (number | null)[]) => a.map((x) => (x === null ? undefined : KNOW.get(x))).filter((k): k is NonNullable<typeof k> => !!k);

function plan(map: GameMap, us: number[]): string {
  const k = us.map((id) => KNOW.get(id)).filter((x): x is NonNullable<typeof x> => !!x); if (k.length < 3) return '';
  const val: Record<string, number> = { C: 3, U: 2.5, S: 2, R: 2, D: 1.5, T: 1, A: 0 };
  const mid = [...k].sort((a, b) => val[b.cls] + b.range * 0.3 - val[a.cls] - a.range * 0.3)[0], rest = k.filter((x) => x !== mid).map((x) => ru(x.id)).join(' и ');
  const m = ru(mid.id);
  switch (map.mode) {
    case 'gemGrab': return `Центр и кристаллы держит ${m}, фланги закрывают ${rest}. С десятью кристаллами отходите назад.`;
    case 'brawlBall': return `${m} держит центр, ${rest} давят по краям. Мяч отдавайте только после убийства.`;
    case 'heist': return `${m} мешает врагу у прохода, сейф пробивают ${rest}. Не уходите с линии оба сразу.`;
    case 'bounty': return `${m} стоит сзади в центре. ${rest} держат края и не рискуют, когда впереди по звёздам.`;
    case 'knockout': return `Начинайте издалека: ${m} держит центр. ${rest} ждут первого убийства, потом сжимайте круг.`;
    default: return `${m} держит зону, ${rest} встречают врага на подходе, не заходя в зону втроём.`;
  }
}
function Summary({ model, map, s, act, acc }: { model: Model; map: GameMap; s: DraftState; act: Dispatch; acc: Accounts }) {
  const us = s.us as number[], them = s.them as number[], mi = model.modes.indexOf(map.mode), n = model.n;
  const mat = (i: number, j: number) => { const a = model.ix.get(i), b = model.ix.get(j); if (a === undefined || b === undefined) return 0; const k = a < b ? a * n + b : b * n + a, v = (model.matG[k] + model.matM[mi * n * n + k]) / model.q; return a < b ? v : -v; };
  if (s.me === null) return <div class="summary"><p class="plan">{plan(map, us)}</p><WhoMe s={s} act={act} /><p class="note">Отметь своего бойца, и я покажу твою сборку.</p></div>;
  const id = us[s.me], b = myBuild(model, map, s, id, acc.mine), v = them.map((t) => [t, mat(id, t)] as const).sort((x, y) => y[1] - x[1]), hunt = v[0], fear = v[2];
  return <div class="summary"><p class="plan">{plan(map, us)}</p>
    {b && <article class="kit mine"><Face id={id} /><div><h3>Твоя сборка: {ru(id)}</h3>
      <dl><dt>Гаджет</dt><dd><b>{b.gadget.name}</b> {b.gadget.text}{b.gadget.why && <q>{b.gadget.why}</q>}{b.gadget.better && <q class="lack">лучше подошёл бы {b.gadget.better}, но он не куплен</q>}{b.gadget.close && <q>второй почти не хуже</q>}</dd>
        <dt>Пассивка</dt><dd><b>{b.star.name}</b> {b.star.text}{b.star.why && <q>{b.star.why}</q>}{b.star.better && <q class="lack">лучше подошла бы {b.star.better}, но она не куплена</q>}{b.star.close && <q>вторая почти не хуже</q>}</dd>
        <dt>Снаряжение</dt><dd>{b.gears.map((g, j) => <span key={g.id}>{j ? ', ' : ''}<b>{g.name}</b>{!g.owned && ' (не куплено)'}</span>)}<q>{b.gears[0]?.why}</q></dd></dl>
      <p class="duel">{hunt[1] > 0.03 && <span class="good">Лови: {ru(hunt[0])} ({pp(hunt[1])})</span>}{fear[1] < -0.03 && <span class="bad">Осторожно: {ru(fear[0])} ({pp(fear[1])})</span>}</p></div></article>}
    <p class="note">Сборка рассчитана по механике, карте и составам. Какие гаджеты стояли в боях, API не сообщает, поэтому это не статистика побед.</p></div>;
}
function MapPick({ model, s, act }: { model: Model; s: DraftState; act: Dispatch }) {
  const [q, setQ] = useState(''), ref = useRef<HTMLInputElement>(null);
  const entries = useMemo(() => MAPS.map((m) => entry(m.id, m.name, mapRu(m.name), MODES_RU[m.mode])), []);
  const shown = q.trim() ? find(entries, q, 24).map((h) => MAPS.find((m) => m.id === h.key)!) : MAPS;
  const modes = [...new Set(MAPS.map((m) => m.mode))];
  useEffect(() => { const h = (e: KeyboardEvent) => { const a = document.activeElement; if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1 && a?.tagName !== 'INPUT') ref.current?.focus(); }; addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, []);
  const n = (m: GameMap) => model.maps.find((x) => x.id === m.id)?.n ?? 0;
  return <main class="mappick"><div class="setup">
    <h1>Какая карта выпала?</h1>
    <label class="field"><Icon d="M10 3a7 7 0 1 0 4.3 12.5l5 5 1.4-1.4-5-5A7 7 0 0 0 10 3Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" /><input ref={ref} value={q} placeholder="Название карты или режим" aria-label="Название карты или режим" onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && shown[0]) act({ t: 'map', id: shown[0].id }); }} /></label>
    <fieldset class="seg"><legend>Кто пикает первым</legend>{(['us', 'them'] as const).map((v) => <label key={v} class={v + (s.first === v ? ' on' : '')}><input type="radio" name="first" checked={s.first === v} onChange={() => act({ t: 'first', v })} />{v === 'us' ? 'Мы' : 'Соперник'}</label>)}</fieldset>
  </div>
    {shown.length === 0 && <p class="wait">Такой карты в этом сезоне нет. Попробуй название режима.</p>}
    <div class="modes">{modes.map((mode) => { const list = shown.filter((m) => m.mode === mode); return list.length ? <section key={mode} class="modeset"><h2><span class={'mode m-' + mode} />{MODES_RU[mode]}</h2><div class="maps">{list.map((m) => <button key={m.id} class="mapcard" onClick={() => act({ t: 'map', id: m.id })} title={num(n(m)) + ' драфтов в данных'}><MapBoard map={m} /><b>{mapRu(m.name)}</b><small>{m.name}</small></button>)}</div></section> : null; })}</div>
  </main>;
}
export { en };
