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
import { nextSlot, shareUrl, store, taken, useDraft, type DraftState, type League, type Slot } from './state.ts';
import type { Ask } from './worker.ts';

interface Res { id: number; win: number; turn: string | null; bans?: BanAdvice[]; picks?: Advice[]; threats?: Advice[]; next?: Advice[]; ms: number }
export interface Accounts { mine: Profile | null; mates: (Profile | null)[] }
const LEAGUE: Record<League, string> = { mythic: 'Мифический и выше', diamond: 'Алмаз', low: 'Бронза – золото' };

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

export function DraftPage({ model, raw, acc, trial, openAccount }: { model: Model; raw: unknown; acc: Accounts; trial: Set<number>; openAccount: () => void }) {
  const [s, act] = useDraft();
  const [auto, setAuto] = useState(() => store.get('bs-auto', true));
  const [copied, setCopied] = useState(false);
  const map = MAPS.find((m) => m.id === s.map) ?? null, mi = map ? model.maps.findIndex((m) => m.id === map.id) : -1;
  const slot = nextSlot(s), used = useMemo(() => new Set(taken(s)), [s]);
  const prof = (i: number | null): Profile | null => (i === null ? null : s.me === i ? acc.mine : acc.mates[[0, 1, 2].filter((x) => x !== s.me).indexOf(i)] ?? null);
  const limits = (i: number | null) => {
    const p = prof(i); if (!p) return { allowed: null, bonus: null };
    const r = model.ids.map((id) => readiness(p, id, trial, !!catalogOf(model, id)?.hyperCharges?.length));
    return { allowed: r.map((x) => x.playable), bonus: r.map((x) => x.bonus) };
  };
  const idx = (a: (number | null)[]) => a.filter((x): x is number => x !== null).map((x) => model.ix.get(x)).filter((x): x is number => x !== undefined);
  const phase = slot?.kind === 'ban' ? 'ban' as const : 'pick' as const;
  const ask = useMemo<Omit<Ask, 'id'> | null>(() => {
    if (!map || mi < 0) return null;
    const mineSlot = s.us.indexOf(null), L = limits(phase === 'ban' ? s.me : slot?.kind === 'us' ? slot.i : null), N = limits(mineSlot < 0 ? null : mineSlot);
    return { map: mi, phase, d: { first: s.first, format: s.league === 'mythic' ? 'snake' : 'blind', us: idx(s.us), them: idx(s.them), bans: idx(s.bans) }, allowed: L.allowed, bonus: L.bonus, nextAllowed: N.allowed, nextBonus: N.bonus };
  }, [s, map, mi, acc, trial, model]);
  const res = useEngine(model, raw, ask);
  const entries = useMemo(() => brawlerEntries(model.ids.filter((id) => !used.has(id))), [model, used]);
  const all = useMemo(() => brawlerEntries(model.ids), [model]);
  const list: { id: number }[] = (res?.bans ?? res?.picks ?? res?.threats ?? []).map((a) => ({ id: model.ids[a.i] }));
  const put = (id: number) => act({ t: 'put', id });
  if (!map) return <MapPick model={model} s={s} act={act} />;
  const full = s.us.every((x) => x !== null) && s.them.every((x) => x !== null);
  const meP = s.me !== null ? acc.mine : null;
  const heading = slot?.kind === 'ban' ? (slot.i < 3 ? 'Ваш бан' : 'Бан соперника') : slot?.kind === 'us' ? (s.me === slot.i ? 'Твой пик' : 'Пик вашей команды') : slot?.kind === 'them' ? 'Пик соперника' : 'Драфт готов';
  const share = async () => { try { await navigator.clipboard.writeText(shareUrl(s)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { prompt('Ссылка на драфт', shareUrl(s)); } };
  const win = res?.win ?? null;
  return <main class={'draft' + (full ? ' done' : '')}>
    <section class="bar">
      <button class="mapname" onClick={() => act({ t: 'newMap' })} title="Выбрать другую карту"><span class={'mode m-' + map.mode} /><b>{mapRu(map.name)}</b><small>{MODES_RU[map.mode]}</small></button>
      <div class="bans" aria-label="Баны">{s.league !== 'low' && s.bans.map((id, i) => <SlotView key={i} cls={i < 3 ? 'us' : 'them'} id={id} on={slot?.kind === 'ban' && slot.i === i} label={i < 3 ? 'Наш бан' : 'Бан соперника'} onClick={() => (id !== null ? act({ t: 'clear', s: { kind: 'ban', i } }) : act({ t: 'target', s: { kind: 'ban', i } }))} small />)}</div>
      <div class="tools">
        <button onClick={() => act({ t: 'undo' })} disabled={!s.past.length} aria-label="Отменить" title="Отменить (Backspace)"><Icon d="M9 5 3 10l6 5v-3.5h5a3.5 3.5 0 0 1 0 7h-3v2h3a5.5 5.5 0 0 0 0-11H9Z" /></button>
        <button onClick={() => act({ t: 'reset' })} aria-label="Начать заново" title="Начать заново"><Icon d="M12 4a8 8 0 1 0 7.7 10h-2.1A6 6 0 1 1 12 6c1.7 0 3.2.7 4.2 1.8L13 11h7V4l-2.4 2.4A8 8 0 0 0 12 4Z" /></button>
        <button onClick={share} aria-label="Скопировать ссылку на драфт" title="Скопировать ссылку"><Icon d={copied ? 'm9 16.2-3.5-3.5L4 14.2 9 19 20 8l-1.5-1.5Z' : 'M18 16a3 3 0 0 0-2 .8L8.9 12.7a3 3 0 0 0 0-1.4L16 7.2A3 3 0 1 0 15 5c0 .2 0 .5.1.7L8 9.8a3 3 0 1 0 0 4.4l7.1 4.2-.1.6a3 3 0 1 0 3-3Z'} /></button>
      </div>
    </section>
    <Team side="us" s={s} slot={slot} act={act} acc={acc} openAccount={openAccount} />
    <section class="center">
      <div class="odds" aria-live="polite"><span style={{ width: pct(win ?? 0.5) }} /><b>{win === null ? '…' : pct1(win)}</b><small>{full ? 'шанс взять матч' : 'прогноз при хороших пиках'}</small></div>
      <div class="board-wrap"><MapBoard map={map} us={s.us} them={s.them} /></div>
      <div class="advice">
        <header><h2>{heading}</h2>
          {slot?.kind === 'ban' && <button class="act" onClick={() => act({ t: 'bansDone' })}>К пикам</button>}
          {slot?.kind === 'us' && s.me === null && acc.mine && <small class="hint">Отметь свой слот кнопкой «Я», чтобы учесть прокачку</small>}</header>
        {full ? <Summary model={model} map={map} s={s} acc={acc} prof={prof} />
          : !res ? <p class="wait">Считаю…</p>
          : res.bans ? <ol class="recs">{res.bans.slice(0, 8).map((b, k) => <BanRow key={b.i} k={k} b={b} id={model.ids[b.i]} onClick={() => put(model.ids[b.i])} />)}</ol>
          : res.picks ? <ol class="recs">{res.picks.slice(0, 8).map((a, k) => <PickRow key={a.i} k={k} a={a} model={model} s={s} map={map} prof={prof(slot?.kind === 'us' ? slot.i : null)} onClick={() => put(model.ids[a.i])} />)}</ol>
          : res.threats ? <>
              {res.next && res.next.length > 0 && <p class="ready">Готовь: {res.next.map((a) => ru(model.ids[a.i])).join(', ')}</p>}
              <p class="sub">Сильнее всего у соперника сейчас:</p>
              <ol class="recs">{res.threats.slice(0, 6).map((a, k) => <PickRow key={a.i} k={k} a={a} model={model} s={s} map={map} foe onClick={() => put(model.ids[a.i])} />)}</ol></>
          : null}
        {mi < 0 && <p class="wait">По этой карте пока нет боёв.</p>}
      </div>
    </section>
    <Team side="them" s={s} slot={slot} act={act} acc={acc} openAccount={openAccount} />
    {!full && <section class="dock">
      <BrawlerSearch entries={entries} all={all} auto={auto} placeholder={slot ? `${heading}: имя бойца` : 'Имя бойца'} onPick={put}
        onEmptyEnter={() => slot?.kind === 'ban' && act({ t: 'bansDone' })} onUndo={() => act({ t: 'undo' })} onDigit={(n) => list[n - 1] && put(list[n - 1].id)}
        mark={(id) => { if (!meP || slot?.kind !== 'us' || slot.i !== s.me) return null; const r = readiness(meP, id, trial); return r.playable ? null : r.missing[0]; }} />
      <label class="auto"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.currentTarget.checked); store.set('bs-auto', e.currentTarget.checked); }} />ставить сразу, если совпал один</label>
    </section>}
  </main>;
}

function SlotView({ cls, id, on, label, onClick, small }: { cls: string; id: number | null; on: boolean; label: string; onClick: () => void; small?: boolean }) {
  return <button class={`slot ${cls}${on ? ' on' : ''}${small ? ' sm' : ''}`} onClick={onClick} aria-label={id === null ? `${label}: пусто` : `${label}: ${ru(id)}, убрать`} aria-pressed={on}>{id !== null && <Face id={id} />}</button>;
}
function Team({ side, s, slot, act, acc, openAccount }: { side: 'us' | 'them'; s: DraftState; slot: Slot | null; act: ReturnType<typeof useDraft>[1]; acc: Accounts; openAccount: () => void }) {
  const order = s.league === 'mythic' ? (s.first === side ? [1, 4, 5] : [2, 3, 6]) : null;
  return <section class={'team ' + side} aria-label={side === 'us' ? 'Наша команда' : 'Соперник'}>
    {s[side].map((id, i) => <div key={i} class="seat">
      <SlotView cls={side} id={id} on={slot?.kind === side && slot.i === i} label={side === 'us' ? 'Мы' : 'Соперник'} onClick={() => (id !== null ? act({ t: 'clear', s: { kind: side, i } }) : act({ t: 'target', s: { kind: side, i } }))} />
      <div class="who"><b>{id !== null ? ru(id) : order ? `Пик ${order[i]}` : 'Пусто'}</b>
        {id !== null && KNOW.get(id) && <small>{CLS_RU[KNOW.get(id)!.cls]}</small>}
        {side === 'us' && <button class={'me' + (s.me === i ? ' on' : '')} onClick={() => { act({ t: 'me', i }); if (!acc.mine && s.me !== i) openAccount(); }} aria-pressed={s.me === i}>Я</button>}</div>
    </div>)}
  </section>;
}
function Why({ r, model }: { r: Reason; model: Model }) {
  if (r.kind === 'safe') return <span class="why good">трудно законтрить</span>;
  const good = r.delta >= 0, who = r.who !== undefined ? ru(model.ids[r.who]) : '';
  const t = r.kind === 'map' ? `${pp(r.delta)} на карте` : r.kind === 'vs' ? `${pp(r.delta)} против: ${who}` : r.kind === 'with' ? `${pp(r.delta)} вместе: ${who}` : r.kind === 'risk' ? `боится: ${who}` : `${pp(r.delta)} прокачка`;
  return <span class={'why ' + (good ? 'good' : 'bad')}>{t}{r.kind === 'map' && r.n !== undefined && r.n < 60 ? ', боёв мало' : ''}</span>;
}
function PickRow({ a, k, model, s, map, prof, foe, onClick }: { a: Advice; k: number; model: Model; s: DraftState; map: GameMap; prof?: Profile | null; foe?: boolean; onClick: () => void }) {
  const id = model.ids[a.i], know = KNOW.get(id);
  const top = a.reasons.filter((r) => r.kind === 'map' || r.kind === 'risk' || r.kind === 'safe' || Math.abs(r.delta) >= 0.03);
  top.sort((x, y) => (x.kind === 'map' ? -1 : y.kind === 'map' ? 1 : Math.abs(y.delta) - Math.abs(x.delta)));
  const b = k < 3 && !foe && know ? build({ map, mode: map.mode, self: know, foes: ids(s.them), allies: ids(s.us) }, catalogOf(model, id), prof?.brawlers.find((x) => x.id === 16_000_000 + id), title) : null;
  return <li><button class={'rec' + (k === 0 ? ' best' : '') + (foe ? ' foe' : '')} onClick={onClick}>
    <i>{k + 1}</i><Face id={id} /><span class="body"><b>{ru(id)}</b><span class="whys">{top.slice(0, 3).map((r, j) => <Why key={j} r={r} model={model} />)}</span>
      {b && <small class="mini">{b.gadget.name}, {b.star.name}</small>}</span><strong>{pct1(foe ? 1 - a.win : a.win)}</strong></button></li>;
}
function BanRow({ b, k, id, onClick }: { b: BanAdvice; k: number; id: number; onClick: () => void }) {
  return <li><button class={'rec' + (k === 0 ? ' best' : '')} onClick={onClick}><i>{k + 1}</i><Face id={id} /><span class="body"><b>{ru(id)}</b><span class="whys">
    <span class="why bad">{pp(b.threat)} к обычной замене</span>{b.hard && <span class="why bad">мало хороших ответов</span>}{b.banRate > 0.02 && <span class="why">{(b.banRate * 100).toFixed(0)}% всех банов на карте</span>}</span></span></button></li>;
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
function Summary({ model, map, s, acc, prof }: { model: Model; map: GameMap; s: DraftState; acc: Accounts; prof: (i: number) => Profile | null }) {
  const us = s.us as number[], them = s.them as number[], mi = model.modes.indexOf(map.mode), n = model.n;
  const mat = (i: number, j: number) => { const a = model.ix.get(i)!, b = model.ix.get(j)!; if (a === undefined || b === undefined) return 0; const k = a < b ? a * n + b : b * n + a, v = (model.matG[k] + model.matM[mi * n * n + k]) / model.q; return a < b ? v : -v; };
  const order = s.me !== null ? [s.me, ...[0, 1, 2].filter((x) => x !== s.me)] : [0, 1, 2];
  return <div class="summary"><p class="plan">{plan(map, us)}</p>
    {order.map((i) => {
      const id = us[i], k = KNOW.get(id); if (!k) return null;
      const p = prof(i), b = build({ map, mode: map.mode, self: k, foes: ids(them), allies: ids(us.filter((x) => x !== id)) }, catalogOf(model, id), p?.brawlers.find((x) => x.id === 16_000_000 + id), title);
      const v = them.map((t) => [t, mat(id, t)] as const).sort((x, y) => y[1] - x[1]), hunt = v[0], fear = v[2];
      return <article key={id} class={'kit' + (s.me === i ? ' mine' : '')}><Face id={id} /><div><h3>{ru(id)}{s.me === i && <em>это ты</em>}</h3>
        <dl><dt>Гаджет</dt><dd><b>{b.gadget.name}</b> {b.gadget.text}{b.gadget.why && <q>{b.gadget.why}</q>}{b.gadget.better && <q class="lack">лучше подошёл бы {b.gadget.better}, но он не куплен</q>}{b.gadget.close && <q>второй почти не хуже</q>}</dd>
          <dt>Пассивка</dt><dd><b>{b.star.name}</b> {b.star.text}{b.star.why && <q>{b.star.why}</q>}{b.star.better && <q class="lack">лучше подошла бы {b.star.better}, но она не куплена</q>}{b.star.close && <q>вторая почти не хуже</q>}</dd>
          <dt>Снаряжение</dt><dd>{b.gears.map((g, j) => <span key={g.id}>{j ? ', ' : ''}<b>{g.name}</b>{!g.owned && ' (не куплено)'}</span>)} <q>{b.gears[0]?.why}</q></dd></dl>
        <p class="duel">{hunt[1] > 0.03 && <span class="good">Лови: {ru(hunt[0])} ({pp(hunt[1])})</span>}{fear[1] < -0.03 && <span class="bad">Осторожно: {ru(fear[0])} ({pp(fear[1])})</span>}</p></div></article>;
    })}
    <p class="note">Сборка рассчитана по механике бойцов, карте и составам. В данных боёв выбранных гаджетов нет, поэтому это не статистика побед.</p></div>;
}
function MapPick({ model, s, act }: { model: Model; s: DraftState; act: ReturnType<typeof useDraft>[1] }) {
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
    <fieldset class="seg"><legend>Твой ранг</legend>{(Object.keys(LEAGUE) as League[]).map((v) => <label key={v} class={s.league === v ? 'on' : ''}><input type="radio" name="league" checked={s.league === v} onChange={() => act({ t: 'league', v })} />{LEAGUE[v]}</label>)}</fieldset>
  </div>
    {shown.length === 0 && <p class="wait">Такой карты в этом сезоне нет. Попробуй название режима.</p>}
    <div class="modes">{modes.map((mode) => { const list = shown.filter((m) => m.mode === mode); return list.length ? <section key={mode} class="modeset"><h2><span class={'mode m-' + mode} />{MODES_RU[mode]}</h2><div class="maps">{list.map((m) => <button key={m.id} class="mapcard" onClick={() => act({ t: 'map', id: m.id })} title={num(n(m)) + ' драфтов в данных'}><MapBoard map={m} us={[]} them={[]} /><b>{mapRu(m.name)}</b><small>{m.name}</small></button>)}</div></section> : null; })}</div>
  </main>;
}
export { en };
