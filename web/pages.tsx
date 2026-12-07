import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { sig, viewFor, type Model } from '../engine/model.ts';
import { L, lang, NATIVE, type Lang } from '../engine/i18n.ts';
import { build } from '../engine/builds.ts';
import { clsName } from '../engine/knowledge.ts';
import { cleanTag, maxed, type Profile } from '../engine/account.ts';
import { find } from '../engine/search-text.ts';
import { abilityName, avatar, brawlerEntries, catalogOf, dec, pct1, KNOW, mapName, MAPS, modeName, nm, nmOf, num, pct, plural, pp, ready, seasonMaps, trendOf } from './data.ts';
import { Face, Icon, MapBoard, mapImg, Trend } from './parts.tsx';
import { stalePatch } from './extra.ts';
import { MapPicker } from './start.tsx';
import { API } from './config.ts';
import { store } from './state.ts';
import { ENOUGH, forMap } from '../engine/personal.ts';
import { MyStats } from './forme.tsx';
import { grade, MIN_PICKS, order, valueOf, type Sort } from '../engine/metasort.ts';
import { setMark, useMarks } from './marks.ts';
import { GoogleButton, type Auth } from './auth.tsx';
import { favsOn } from '../engine/favs.ts';
import { toggleFav, useFavs } from './favs.ts';
import { HoldMenu, useHold } from './hold.tsx';
import type { Stats } from './history.ts';
import { devMode, saveTrial } from './trial.ts';

const MapSelect = ({ model, v, set }: { model: Model; v: number; set: (n: number) => void }) =>
  <select value={v} onChange={(e) => set(+e.currentTarget.value)} aria-label={L('Карта', 'Map')}>{[...new Set(MAPS.map((m) => m.mode))].map((mode) => <optgroup key={mode} label={modeName(mode)}>{seasonMaps(model).filter((m) => m.mode === mode).map((m) => <option key={m.id} value={model.maps.findIndex((x) => x.id === m.id)}>{mapName(m.name)}</option>)}</optgroup>)}</select>;
const firstMap = (model: Model) => Math.max(0, model.maps.findIndex((m) => MAPS.some((x) => x.id === m.id)));

const SORTS = (): [Sort, string][] => [['str', L('Сила', 'Strength')], ['wr', L('% побед', 'Win rate')], ['pick', L('Пикрейт', 'Pick rate')]];
const TIERS = ['S', 'A', 'B', 'C', 'D'] as const;
const RARE = 0.05, REAL_GAP = 0.02;
/** Подпись «бьёт твоего» с такого матчапа (логиты, около +1,5% к победе): меньше это шум. */
const VS_SHOW = 0.06;
const TIER_NAMES = () => [L('сильнейшие', 'strongest'), L('сильные', 'strong'), L('выше среднего', 'above average'), L('ниже среднего', 'below average'), L('слабые', 'weak')];
/** Сила бойца на карте как шанс взять матч при прочих равных. */
export function tiers(model: Model, mi: number) {
  const s = model.str[mi], p = model.pick[mi], tot = p.reduce((a, b) => a + b, 0) || 1;
  const mean = s.reduce((a, z, i) => a + z * p[i], 0) / tot;
  return model.ids.map((id, i) => ({ id, i, z: s[i] - mean, win: sig(s[i] - mean), n: p[i], wr: p[i] ? model.win[mi][i] / p[i] : 0, ban: model.ban[mi][i] })).sort((a, b) => b.z - a.z);
}
/** Карта меты и место прокрутки живут выше вкладок, чтобы возврат со страницы бойца попадал туда же. */
export interface MetaPlace { mi: number | null; y: number }
export function MetaPage({ model, mine, trial, st, place, setPlace, open }: { model: Model; mine: Profile | null; trial: Set<number>; st: Stats; place: MetaPlace; setPlace: (p: MetaPlace) => void; open: (id: number, mi: number) => void }) {
  const { mi } = place, set = (n: number | null) => setPlace({ mi: n, y: 0 }), [first, setFirst] = useState('');
  useLayoutEffect(() => { if (place.y) scrollTo(0, place.y); }, []);
  const maps = useMemo(() => seasonMaps(model), [model]);
  const back = (letter = '') => { setFirst(letter); set(null); scrollTo(0, 0); };
  useEffect(() => {
    if (mi === null) return;
    // на открытой карте буква сразу начинает новый поиск, Esc и Backspace возвращают к нему
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); back(); }
      else if (e.key.length === 1 && /[\p{L}\d]/u.test(e.key)) { e.preventDefault(); back(e.key); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [mi]);
  const own = useMemo(() => maxed(mine), [mine]);
  const rows = useMemo(() => (mi === null ? [] : tiers(model, mi)), [model, mi]);
  const [sort, setSort] = useState<Sort>(() => store.get<Sort>('bs-meta-sort', 'str'));
  const marks = useMarks(), favs = useFavs(), hold = useHold();
  /** Кнопка карты живёт в верхней полосе справа, рядом с вкладками. */
  const [bar, setBar] = useState<HTMLElement | null>(null);
  useEffect(() => setBar(document.getElementById('bar-end')), []);
  const favIds = mi === null ? [] : favsOn(favs, model.maps[mi].id);
  const loved = useMemo(() => Object.fromEntries(Object.entries(marks).filter(([, v]) => v === 'my')) as typeof marks, [marks]);
  const fm = useMemo(() => (mi === null ? null : forMap(model, mi, { marks: loved, favs: favIds, ready: mine ? (id) => ready(model, mine, id, trial, st.hist) : undefined, hist: st.hist })), [model, mi, mine, trial, st.hist, loved, favIds.join()]);
  if (mi === null) return <MapPicker maps={maps} initial={first} onPick={(m) => { setFirst(''); set(model.maps.findIndex((x) => x.id === m.id)); scrollTo(0, 0); }} />;
  const matches = model.maps[mi].n, ok = order(rows, sort, matches), g = grade(ok, sort, matches), few = rows.filter((r) => r.n < MIN_PICKS);
  const val = (x: (typeof rows)[number]) => valueOf(x, sort, matches), shown = (x: (typeof rows)[number]) => pct1(val(x));
  const vals = ok.map(val), lo = Math.min(...vals), hi = Math.max(...vals);
  const pick = (k: Sort) => { setSort(k); store.set('bs-meta-sort', k); };
  const go = (id: number) => { setPlace({ mi, y: scrollY }); open(id, mi); };
  const info = (x: (typeof rows)[number]) => L(`${num(x.n)} пиков, побед ${pct(x.wr)}, банов ${num(x.ban)}`, `${num(x.n)} picks, ${pct(x.wr)} wins, ${num(x.ban)} bans`);
  const cls = (id: number) => 'tile' + (own.has(id) ? ' own' : ''), tip = (id: number, s = '') => (own.has(id) ? L('11 сила', 'Power 11') + (s && `, ${s}`) : s) || undefined;
  const map = MAPS.find((m) => m.id === model.maps[mi].id), mapId = model.maps[mi].id, mineHere = favsOn(favs, mapId);
  type Row = (typeof rows)[number];
  /** Редкий пик: на карте его берут меньше чем в 5% матчей, сила тогда держится на особых составах. Помечаем только высокие ярусы: ниже это никого не обманывает. */
  const rare = (x: Row) => x.n >= MIN_PICKS && x.n < RARE * matches && x.win >= 0.52;
  const rareNote = (x: Row) => L(`берут в ${pct(x.n / matches)} матчей, работает в особых составах`, `picked in ${pct(x.n / matches)} of matches, works in specific line-ups`);
  const tile = (x: Row) => <li key={x.id}><button class={cls(x.id) + (rare(x) ? ' rare' : '')} title={tip(x.id, info(x) + (rare(x) ? `. ${rareNote(x)}` : ''))} onClick={() => go(x.id)} {...hold.bind(x.id)}><Face id={x.id} dim={x.n < MIN_PICKS} /><b>{nm(x.id)}</b>{x.n >= MIN_PICKS && <span>{pct1(x.win)}<Trend v={trendOf(model, x.i, mi)} /></span>}{x.n >= MIN_PICKS && Math.abs(x.wr - x.win) >= REAL_GAP && <small class="real">{L(`в боях ${pct1(x.wr)}`, `${pct1(x.wr)} in games`)}</small>}<small>{num(x.n)}</small>{rare(x) && <em class="rare">{L('редкий пик', 'rare pick')}</em>}</button></li>;
  const favRows = rows.filter((x) => mineHere.includes(x.id));
  const menuItems = (id: number) => [{ label: mineHere.includes(id) ? L('Убрать из избранного на этой карте', 'Remove from favourites on this map') : L('В избранное на этой карте', 'Add to favourites on this map'), run: () => toggleFav(mapId, id) }, { label: L('Открыть страницу бойца', 'Open brawler page'), run: () => go(id) }];
  return <main class="page meta">{bar && map && createPortal(<button class="picked bar" title={L('Выбрать другую карту', 'Choose another map')} onClick={() => back()}><span class="thumb"><img src={mapImg(map.id)} alt="" draggable={false} /></span><b>{mapName(map.name)}</b><Icon d="M10 3a7 7 0 1 0 4.3 12.5l5 5 1.4-1.4-5-5A7 7 0 0 0 10 3Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" /></button>, bar)}
    <div class="metagrid">{map && <aside><MapBoard map={map} />{fm && mine && fm.bans.length > 0 && <section class="banlist"><h3>{L('Лучше забанить', 'Better to ban')}</h3><ol>{fm.bans.map((b) => { const up = (sig(b.threat) - 0.5) * 100, hit = b.vsMine && b.vsMine.z >= VS_SHOW ? model.ids[b.vsMine.i] : null, why = [L(`сильнее обычного на ${dec(up)}%`, `above average by ${dec(up)}%`), hit !== null && L(`опасен для ${nmOf(hit)}`, `dangerous for ${nm(hit)}`), b.hard && L('мало хороших ответов', 'few good answers'), b.vs && b.vs.n >= ENOUGH && b.vs.z < 0 && L(`твои победы против: ${b.vs.wins} из ${b.vs.n}`, `your wins against: ${b.vs.wins} of ${b.vs.n}`)].filter(Boolean).join(', '); return <li key={b.id}><button title={why} onClick={() => go(b.id)} {...hold.bind(b.id)}><Face id={b.id} /><span><b>{nm(b.id)}</b><em>+{dec(up)}%</em>{hit !== null && <small>{L(`опасен для ${nmOf(hit)}`, `dangerous for ${nm(hit)}`)}</small>}</span></button></li>; })}</ol></section>}</aside>}<div>{favRows.length > 0 && <section class="tier favs"><h2>{L('Мои', 'Mine')}<small>{L('на этой карте', 'on this map')}</small></h2><ul>{favRows.map(tile)}</ul></section>}<div class="sorts"><div class="seg" role="group" aria-label={L('Порядок', 'Order')}>{SORTS().map(([k, name]) => <button key={k} aria-pressed={sort === k} onClick={() => pick(k)}>{name}</button>)}</div></div>
      {sort !== 'str'
        ? <ol class={'rank' + (sort === 'pick' ? ' picks' : '')}>{ok.map((x, k) => <li key={x.id}><button class={own.has(x.id) ? 'own' : ''} title={tip(x.id, info(x))} onClick={() => go(x.id)} {...hold.bind(x.id)}><i>{k + 1}</i><Face id={x.id} /><b>{nm(x.id)}</b><span class="meter"><u style={{ width: `${8 + 92 * (hi > lo ? (val(x) - lo) / (hi - lo) : 1)}%` }} /></span>{sort === 'wr' && <em>{shown(x)}</em>}<small>{lang === 'ru' ? `${num(x.n)} ${plural(x.n, 'матч', 'матча', 'матчей')}` : `${num(x.n)} matches`}</small></button></li>)}</ol>
        : TIERS.map((t, k) => { const r = ok.filter((_, i) => g[i] === t).sort((a, b) => +own.has(b.id) - +own.has(a.id)); return r.length ? <section key={t} class={'tier t' + t}><h2>{t}<small>{TIER_NAMES()[k]}</small></h2><ul>{r.map(tile)}</ul></section> : null; })}
      {few.length > 0 && <section class="tier few"><h2>?<small>{L('мало данных, меньше 30 пиков', 'not enough data, under 30 picks')}</small></h2><ul>{few.map(tile)}</ul></section>}</div></div>{hold.spot && <HoldMenu spot={hold.spot} close={hold.close} items={menuItems(hold.spot.id)} />}</main>;
}
/** from: страницу открыли из меты, туда же и возвращаемся. */
export interface BrawlerPlace { id: number | null; mi: number | null; from: boolean }
export function BrawlersPage({ model, place, setPlace, backToMeta }: { model: Model; place: BrawlerPlace; setPlace: (p: BrawlerPlace) => void; backToMeta: () => void }) {
  const [q, setQ] = useState(''), id = place.id, mi = place.mi ?? firstMap(model);
  const setId = (x: number | null) => { setPlace(x === null ? { ...place, id: null, from: false } : { ...place, id: x }); scrollTo(0, 0); }, setMi = (n: number) => setPlace({ ...place, mi: n });
  useEffect(() => {
    if (id === null) return;
    const key = (e: KeyboardEvent) => { if ((e.key === 'Escape' || e.key === 'Backspace') && !e.metaKey && !e.ctrlKey && !/INPUT|SELECT/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); place.from ? backToMeta() : setId(null); } };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [place]);
  const entries = useMemo(() => brawlerEntries(model.ids), [model]), shown = q.trim() ? find(entries, q, 40).map((h) => h.key) : [...model.ids].sort((a, b) => nm(a).localeCompare(nm(b), lang));
  const v = useMemo(() => viewFor(model, mi), [model, mi]);
  if (id === null || !model.ix.has(id)) return <main class="page"><header class="top"><h1>{L('Бойцы', 'Brawlers')}</h1><input class="plain" value={q} placeholder={L('Имя бойца', 'Brawler name')} aria-label={L('Имя бойца', 'Brawler name')} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && shown[0] !== undefined && setId(shown[0])} /></header><ul class="roster">{shown.map((x) => <li key={x}><button onClick={() => setId(x)}><Face id={x} /><b>{nm(x)}</b></button></li>)}</ul></main>;
  const i = model.ix.get(id)!, n = model.n, know = KNOW.get(id), map = MAPS.find((m) => m.id === model.maps[mi].id) ?? null, mode = model.modes.indexOf(v.mode);
  const vs = model.ids.map((x, j) => ({ x, z: v.mat[i * n + j], n: model.nVs[mode * n * n + i * n + j] })).filter((r) => r.x !== id && r.n >= 20).sort((a, b) => b.z - a.z);
  const wi = model.ids.map((x, j) => ({ x, z: v.syn[i * n + j], n: model.nWith[mode * n * n + i * n + j] })).filter((r) => r.x !== id && r.n >= 20).sort((a, b) => b.z - a.z);
  const onMaps = model.maps.map((m, k) => ({ m, k, t: tiers(model, k).find((t) => t.id === id)! })).filter((r) => r.t.n >= 30 && MAPS.some((x) => x.id === r.m.id)).sort((a, b) => b.t.z - a.t.z);
  const b = know && build({ map, mode: v.mode, self: know, foes: [], allies: [] }, catalogOf(model, id), null, abilityName), st = model.stat[id];
  const List = ({ t, r }: { t: string; r: { x: number; z: number; n: number }[] }) => <section class="plist"><h2>{t}</h2>{r.length ? <ul>{r.map((y) => <li key={y.x}><button onClick={() => setId(y.x)}><Face id={y.x} /><b>{nm(y.x)}</b><span class={y.z >= 0 ? 'good' : 'bad'}>{pp(y.z)}</span><small>{num(y.n)}</small></button></li>)}</ul> : <p class="wait">{L('Пока мало общих боёв.', 'Not enough shared battles yet.')}</p>}</section>;
  return <main class="page one"><header class="top"><div class="backs">{place.from && <button class="act" onClick={backToMeta}>{L('Назад к мете', 'Back to meta')}</button>}<button class="act ghost" onClick={() => setId(null)}>{L('Все бойцы', 'All brawlers')}</button></div><MapSelect model={model} v={mi} set={setMi} /></header>
    <div class="hero"><Face id={id} size={112} /><div><h1>{nm(id)} <Trend v={trendOf(model, i, null)} /></h1><p>{know && clsName(know.cls)}</p>{st && <p>{L(`За раунд: ${dec(st[0])} убийства, ${dec(st[1])} смерти, ${num(Math.round(st[2] / 100) * 100)} урона`, `Per round: ${dec(st[0])} takedowns, ${dec(st[1])} deaths, ${num(Math.round(st[2] / 100) * 100)} damage`)}{st[3] > 3000 ? L(`, ${num(Math.round(st[3] / 100) * 100)} лечения`, `, ${num(Math.round(st[3] / 100) * 100)} healing`) : ''}</p>}</div></div>
    <div class="cols"><List t={L('Кого контрит', 'Counters')} r={vs.filter((x) => x.z > 0).slice(0, 8)} /><List t={L('Кто его контрит', 'Countered by')} r={vs.filter((x) => x.z < 0).reverse().slice(0, 8)} /><List t={L('С кем сильнее', 'Better with')} r={wi.filter((x) => x.z > 0).slice(0, 8)} />
      <section class="plist"><h2>{L('Лучшие карты', 'Best maps')}</h2><ul>{onMaps.slice(0, 8).map((r) => <li key={r.k}><button onClick={() => setMi(r.k)}><span class={'mode m-' + r.m.mode} /><b>{mapName(r.m.name)}</b><span class={r.t.z >= 0 ? 'good' : 'bad'}>{pct(r.t.win)}</span><small>{num(r.t.n)}</small></button></li>)}</ul></section></div>
    <p class="note">{L('Матчапы и связки считаются отдельно от силы бойца, в режиме выбранной карты. Число справа: сколько общих боёв в данных.', 'Matchups and pairings are measured apart from raw strength, in the mode of the chosen map. The number on the right is how many shared battles there are.')}</p>
    {!know && <p class="note">{L('Боец новый: статистика считается по боям, а сборки для него пока нет.', 'New brawler: stats come from battles, but there is no build for it yet.')}</p>}
    {know && <Stale model={model} id={id} />}
    {b && map && <section class="kit solo"><div><h3>{L(`Сборка на карте «${mapName(map.name)}»`, `Build on ${mapName(map.name)}`)}</h3><dl><dt>{L('Гаджет', 'Gadget')}</dt><dd><b>{b.gadget.name}</b> {b.gadget.text}{b.gadget.why && <q>{b.gadget.why}</q>}</dd><dt>{L('Пассивка', 'Star Power')}</dt><dd><b>{b.star.name}</b> {b.star.text}{b.star.why && <q>{b.star.why}</q>}</dd><dt>{L('Снаряжение', 'Gears')}</dt><dd>{b.gears.map((g) => g.name).join(', ')}</dd></dl></div></section>}</main>;
}
export async function fetchProfile(tag: string): Promise<Profile> {
  const r = await fetch(`${API}/player/${tag.slice(1)}`);
  if (r.status === 404) throw new Error(L('Игрока с таким тегом нет. Проверь тег в профиле игры.', 'No player with this tag. Check it in your game profile.'));
  if (r.status === 429) throw new Error(L('Слишком много запросов. Подожди минуту.', 'Too many requests. Wait a minute.'));
  if (!r.ok) throw new Error(L('Сервер Brawl Stars не отвечает. Попробуй позже.', 'The Brawl Stars server is not responding. Try later.'));
  return { ...(await r.json()), fetched: Date.now() } as Profile;
}
/** Любимые бойцы: враги, опасные для них, поднимаются в «Лучше забанить». Поиск, чтобы не листать сотню портретов. */
function Loved({ model, synced }: { model: Model; synced: boolean }) {
  const m = useMarks(), [q, setQ] = useState(''), [all, setAll] = useState(false);
  const entries = useMemo(() => brawlerEntries(model.ids), [model]), byName = (a: number, b: number) => nm(a).localeCompare(nm(b), lang);
  const loved = model.ids.filter((id) => m[id] === 'my').sort(byName);
  const shown = q.trim() ? find(entries, q, 18).map((h) => h.key) : all ? [...model.ids].sort(byName) : [];
  const toggle = (id: number) => setMark(id, m[id] === 'my' ? undefined : 'my');
  const Tile = ({ id }: { id: number }) => <li><button class={m[id] === 'my' ? 'my' : ''} aria-pressed={m[id] === 'my'} title={m[id] === 'my' ? L('Убрать из любимых', 'Remove from favourites') : L('В любимые', 'Add to favourites')} onClick={() => toggle(id)}><Face id={id} /><b>{nm(id)}</b></button></li>;
  return <section class="plist loved"><h2>{L('Любимые бойцы', 'Favourite brawlers')}</h2><p class="sub">{L('Враги, опасные для них, поднимаются в «Лучше забанить» на картах.', 'Enemies that are dangerous for them move up in “Better to ban”.')} {synced ? L('Сохраняются в аккаунте Google.', 'Saved to your Google account.') : L('Хранятся в этом браузере.', 'Stored in this browser.')}</p>
    {loved.length > 0 ? <ul class="roster small marks">{loved.map((id) => <Tile key={id} id={id} />)}</ul> : <p class="wait">{L('Пока никого. Найди бойца ниже и нажми на него.', 'Nobody yet. Find a brawler below and tap it.')}</p>}
    <div class="find"><input class="plain" type="search" value={q} placeholder={L('Найти бойца', 'Find a brawler')} aria-label={L('Найти бойца', 'Find a brawler')} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && shown[0] !== undefined) { toggle(shown[0]); setQ(''); } }} />{!q.trim() && <button class="act ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? L('Скрыть всех', 'Hide all') : L('Показать всех', 'Show all')}</button>}</div>
    {shown.length > 0 && <ul class="roster small marks">{shown.map((id) => <Tile key={id} id={id} />)}</ul>}{q.trim() && !shown.length && <p class="wait">{L('Никого не нашёл.', 'No matches.')}</p>}</section>;
}
/** mates остались от драфта: в старых сохранениях они есть, на сайте больше не нужны. */
export interface Accounts { mine: Profile | null; mates: (Profile | null)[] }
/** Языки: подсказки и игровые названия выбираются отдельно. */
export interface Langs { ui: Lang; names: Lang; setUi: (l: Lang) => void; setNames: (l: Lang) => void }
const LangPick = ({ label, v, set }: { label: string; v: Lang; set: (l: Lang) => void }) => <div class="langrow"><span>{label}</span><div class="seg" role="group" aria-label={label}>{(['ru', 'en'] as const).map((x) => <button key={x} lang={x} aria-pressed={v === x} onClick={() => set(x)}>{NATIVE[x]}</button>)}</div></div>;
const LangSection = ({ langs, synced }: { langs: Langs; synced: boolean }) => <section class="langs"><h2>{L('Язык', 'Language')}</h2>
  <LangPick label={L('Подсказки и интерфейс', 'Tips and interface')} v={langs.ui} set={langs.setUi} />
  <LangPick label={L('Названия бойцов, карт и режимов', 'Brawler, map and mode names')} v={langs.names} set={langs.setNames} />
  <p class="sub">{synced ? L('Сохраняется в аккаунте Google и работает на всех твоих устройствах.', 'Saved to your Google account and used on all your devices.') : L('Хранится в этом браузере.', 'Saved in this browser.')}</p></section>;
/** Вход через Google: зачем он, что хранится, выход и удаление. */
function SignIn({ auth }: { auth: Auth }) {
  if (auth.state === 'off') return null;
  const err = auth.error === 'denied' ? L('Google не подтвердил вход. Попробуй ещё раз.', 'Google did not confirm the sign-in. Try again.') : auth.error === 'net' ? L('Нет связи с сервером входа. Здесь всё работает, синхронизация продолжится позже.', 'Cannot reach the sign-in server. Everything here still works; syncing resumes later.') : null;
  const erase = async () => { if (confirm(L('Удалить из аккаунта сайта тег, избранное, любимых бойцов, языки и историю боёв? Это нельзя отменить. На этом устройстве настройки останутся.', 'Delete your tag, favourites, favourite brawlers, languages and battle history from the site account? This cannot be undone. Settings on this device stay.')) && !(await auth.erase())) alert(L('Не получилось удалить: нет связи с сервером.', 'Could not delete: cannot reach the server.')); };
  return <section class="signin"><h2>{L('Вход', 'Sign-in')}</h2>
    {auth.state === 'in' ? <><p>{L('Ты вошёл через Google. Тег, избранное, любимые бойцы и языки сохраняются в аккаунте и открываются на других устройствах.', 'You are signed in with Google. Your tag, favourites, favourite brawlers and languages are saved to the account and open on your other devices.')}</p>
      <div class="chips"><button class="act ghost" onClick={() => void auth.signOut()}>{L('Выйти', 'Sign out')}</button><button class="act ghost danger" onClick={() => void erase()}>{L('Удалить мои данные', 'Delete my data')}</button></div></>
      : <><p>{L('Войди через Google, чтобы тег, избранное, любимые бойцы и языки были на всех устройствах. От Google сайт получает только подтверждение входа: почту, имя и пароль он не хранит.', 'Sign in with Google to keep your tag, favourites, favourite brawlers and languages on all devices. The site only gets a sign-in confirmation from Google: it does not store your email, name or password.')}</p>
        {auth.state === 'busy' ? <p class="wait">{L('Вхожу…', 'Signing in…')}</p> : <GoogleButton onCredential={(c) => void auth.signIn(c)} locale={lang} />}</>}
    {err && <p class="err" role="alert">{err}</p>}</section>;
}
export function AccountPage({ model, acc, st, setAcc, trial, setTrial, langs, auth }: { model: Model; acc: Accounts; st: Stats; setAcc: (a: Accounts) => void; trial: Set<number>; setTrial: (t: Set<number>) => void; langs: Langs; auth: Auth }) {
  const synced = auth.state === 'in', dev = useMemo(devMode, []);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [show, setShow] = useState(false);
  const load = async (text: string) => {
    const tag = cleanTag(text); if (!tag) return setErr(L('Тег состоит из цифр 0, 2, 8, 9 и букв PYLQGRJCUV.', 'A tag has the digits 0, 2, 8, 9 and letters PYLQGRJCUV.'));
    setBusy(true); setErr(null);
    try { const p = await fetchProfile(tag); setAcc({ ...acc, mine: p }); if (p.tag !== acc.mine?.tag) void st.enable(p.tag); }
    catch (e) { setErr((e as Error).message.includes('fetch') ? L('Нет связи с сервером профилей.', 'Cannot reach the profile server.') : (e as Error).message); }
    setBusy(false);
  };
  const drop = () => { if (st.on) void st.disable(); setAcc({ ...acc, mine: null }); };
  const pr = acc.mine;
  return <main class="page acc"><h1>{L('Настройки', 'Settings')}</h1><SignIn auth={auth} /><LangSection langs={langs} synced={synced} />
    {API ? <section class="plist account"><h2>{L('Аккаунт Brawl Stars', 'Brawl Stars account')}</h2><p class="sub">{L(`Тег из профиля игры, пароль не нужен. С ним сайт видит твоих бойцов 11 силы и собирает историю твоих ранговых боёв без тегов других игроков. Отключение удаляет историю. ${synced ? 'Тег сохраняется в аккаунте Google.' : 'Тег хранится в этом браузере.'}`, `The tag from your game profile, no password. With it the site sees your Power 11 brawlers and keeps a history of your ranked battles without other players’ tags. Disconnecting deletes the history. ${synced ? 'The tag is saved to your Google account.' : 'The tag is stored in this browser.'}`)}</p>
      {pr && <div class="who">{pr.icon ? <img class="ava" src={avatar(pr.icon)} alt="" width={56} height={56} /> : null}<span><b>{pr.name}</b><small>{pr.tag}, {num(pr.trophies)} {L('кубков', 'trophies')}{pr.rankedElo ? `, ${num(pr.rankedElo)} Elo` : ''}, {L('бойцов 11 силы', 'Power 11 brawlers')}: {pr.brawlers.filter((b) => b.power >= 11).length}</small></span></div>}
      <form class="tag" onSubmit={(e) => { e.preventDefault(); void load((e.currentTarget.elements.namedItem('tag') as HTMLInputElement).value); }}>
        <label>{L('Твой тег', 'Your tag')}<input name="tag" placeholder="#2PP0LYQ" key={pr?.tag ?? ''} defaultValue={pr?.tag ?? ''} autocapitalize="characters" autocomplete="off" spellcheck={false} /></label>
        <button class="act" disabled={busy}>{busy ? L('Загружаю…', 'Loading…') : pr ? L('Обновить', 'Refresh') : L('Подключить', 'Connect')}</button>{pr && <button type="button" class="act ghost" onClick={drop}>{L('Отключить', 'Disconnect')}</button>}
        {err && <p class="err" role="alert">{err}</p>}</form></section>
      : <section class="plist"><h2>{L('Аккаунт Brawl Stars', 'Brawl Stars account')}</h2><p class="lead">{L('Подключение аккаунта ещё не настроено: нужен сервер профилей на Cloudflare. Мета и сборки работают без него.', 'The profile server is not set up yet. Meta and builds work without it.')}</p></section>}
    <Loved model={model} synced={synced} />
    {dev && <section class="plist dev"><h2>{L('Бесплатные бойцы сезона', 'Free brawlers this season')}</h2><p class="sub">{L('Видно только в режиме разработчика (#dev, выключить: #nodev). Список берётся из боёв; правка действует до смены списка в новом сезоне.', 'Developer mode only (#dev, off: #nodev). The list comes from battles; an edit lasts until the list changes next season.')}</p><div class="chips">{[...trial].map((id) => <span key={id}>{nm(id)}</span>)}<button class="act ghost" onClick={() => setShow(!show)}>{show ? L('Готово', 'Done') : L('Изменить', 'Edit')}</button></div>
      {show && <ul class="roster small">{model.ids.map((id) => <li key={id}><button class={trial.has(id) ? 'on' : ''} aria-pressed={trial.has(id)} onClick={() => { const t = new Set(trial); t.has(id) ? t.delete(id) : t.add(id); setTrial(t); saveTrial(model.trial, t); }}><Face id={id} /><b>{nm(id)}</b></button></li>)}</ul>}</section>}</main>;
}
/** Статистика: свои бои, что качать и что докупить. Без тега тут только приглашение подключить его. */
export function StatsPage({ model, acc, st, trial, toSettings }: { model: Model; acc: Accounts; st: Stats; trial: Set<number>; toSettings: () => void }) {
  const p = acc.mine;
  const up = useMemo(() => {
    if (!p) return null;
    const list = model.ids.map((id) => ({ id, r: ready(model, p, id, trial) }));
    const can = new Set(list.filter((x) => x.r.playable && !x.r.trial).map((x) => x.id));
    // ценность: насколько чаще боец входит в лучшие варианты на картах сезона, чем то, что уже есть
    const gain = new Map<number, { v: number; on: [string, number][] }>();
    model.maps.forEach((m, mi) => {
      if (!MAPS.some((x) => x.id === m.id)) return;
      const t = tiers(model, mi).filter((x) => x.n >= 30), mine = t.filter((x) => can.has(x.id)), bar = mine[Math.min(5, mine.length - 1)]?.z ?? -0.2;
      for (const x of t) if (!can.has(x.id) && x.z > bar) { const g = gain.get(x.id) ?? { v: 0, on: [] }; g.v += x.z - bar; g.on.push([mapName(m.name), x.z - bar]); gain.set(x.id, g); }
    });
    // у каждого бойца свои карты: где он добавляет больше всего
    const todo = [...gain].sort((a, b) => b[1].v - a[1].v).slice(0, 6).map(([id, g]) => ({ id, v: g.v, maps: g.on.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n), r: list.find((x) => x.id === id)!.r }));
    const polish = list.filter((x) => x.r.playable && !x.r.trial && x.r.missing.length).map((x) => ({ ...x, s: model.maps.reduce((a, _, mi) => Math.max(a, model.pick[mi][model.ix.get(x.id)!] >= 30 ? model.str[mi][model.ix.get(x.id)!] : -9), -9) })).sort((a, b) => b.s - a.s).slice(0, 6);
    return { can, todo, polish };
  }, [p, model, trial, lang]);
  if (!p || !up) return <main class="page"><h1>{L('Статистика', 'Stats')}</h1><p class="lead">{L('Здесь будут твои бои по картам и бойцам, кого качать дальше и что докупить. Для этого подключи тег из профиля игры.', 'Your battles by map and brawler, what to upgrade next and what to buy will be here. Connect your game tag first.')}</p><div class="chips"><button class="act" onClick={toSettings}>{L('Подключить тег', 'Connect tag')}</button></div></main>;
  return <main class="page acc"><h1>{L('Статистика', 'Stats')}</h1>
    <MyStats st={st} mine={p} />
    <section class="plist"><h2>{L('Что качать дальше', 'What to upgrade next')}</h2><p class="sub">{L(`Кто сильнее всего добавит вариантов на картах сезона. Сейчас тебе доступно ${up.can.size}.`, `Who adds the most options on this season's maps. You have ${up.can.size} available.`)}</p><ul>{up.todo.map((x) => <li key={x.id} class="row"><Face id={x.id} /><span><b>{nm(x.id)}</b><small>{x.maps.join(', ')}</small></span><em>{x.r.missing.join(', ')}</em></li>)}</ul></section>
    <section class="plist"><h2>{L('Что докупить сильным бойцам', 'What to buy for strong brawlers')}</h2><ul>{up.polish.map((x) => <li key={x.id} class="row"><Face id={x.id} /><span><b>{nm(x.id)}</b></span><em>{x.r.missing.join(', ')}</em></li>)}</ul></section></main>;
}
export const Stale = ({ model, id }: { model: Model; id: number }) => { const p = stalePatch(model, id); return p ? <p class="note warn">{L(`Баланс от ${new Date(p.date).toLocaleDateString('ru-RU')} изменил бойца, сборка может устареть.`, `The ${new Date(p.date).toLocaleDateString('en-GB')} balance changed this brawler, the build may be outdated.`)}</p> : null; };
/** Обязательная подпись: правила Supercell о фан-контенте и лицензия вики. */
export const Footer = () => <footer><p>{L('Материал неофициальный и не одобрен Supercell.', 'This material is unofficial and is not endorsed by Supercell.')} <a href="https://www.supercell.com/fan-content-policy" target="_blank" rel="noreferrer">{L('Правила о фан-контенте', 'Fan Content Policy')}</a>. {L('Механика и названия: вики Brawl Stars (CC BY-SA). Картинки: Brawlify CDN.', 'Mechanics and names: Brawl Stars wiki (CC BY-SA). Images: Brawlify CDN.')}</p></footer>;
