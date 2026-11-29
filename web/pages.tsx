import { useMemo, useState } from 'preact/hooks';
import { sig, viewFor, type Model } from '../engine/model.ts';
import { build } from '../engine/builds.ts';
import { CLS_RU } from '../engine/knowledge.ts';
import { cleanTag, readiness, type Profile } from '../engine/account.ts';
import { find } from '../engine/search-text.ts';
import { MODES_RU } from '../knowledge/names.ts';
import { brawlerEntries, catalogOf, en, KNOW, mapRu, MAPS, num, pct, plural, pp, ru, title } from './data.ts';
import { Face, MapBoard } from './parts.tsx';
import { API } from './config.ts';
import { store } from './state.ts';
import type { Accounts } from './draft.tsx';

const MapSelect = ({ model, v, set }: { model: Model; v: number; set: (n: number) => void }) =>
  <select value={v} onChange={(e) => set(+e.currentTarget.value)} aria-label="Карта">{[...new Set(MAPS.map((m) => m.mode))].map((mode) => <optgroup key={mode} label={MODES_RU[mode]}>{MAPS.filter((m) => m.mode === mode && model.maps.some((x) => x.id === m.id)).map((m) => <option key={m.id} value={model.maps.findIndex((x) => x.id === m.id)}>{mapRu(m.name)}</option>)}</optgroup>)}</select>;
const firstMap = (model: Model) => Math.max(0, model.maps.findIndex((m) => MAPS.some((x) => x.id === m.id)));

/** Сила бойца на карте как шанс взять матч при прочих равных. */
export function tiers(model: Model, mi: number) {
  const s = model.str[mi], p = model.pick[mi], tot = p.reduce((a, b) => a + b, 0) || 1;
  const mean = s.reduce((a, z, i) => a + z * p[i], 0) / tot;
  return model.ids.map((id, i) => ({ id, i, z: s[i] - mean, win: sig(s[i] - mean), n: p[i], wr: p[i] ? model.win[mi][i] / p[i] : 0, ban: model.ban[mi][i] })).sort((a, b) => b.z - a.z);
}
export function MetaPage({ model }: { model: Model }) {
  const [mi, set] = useState(() => firstMap(model));
  const rows = useMemo(() => tiers(model, mi), [model, mi]);
  const cut: [string, number, string][] = [['S', 0.54, 'сильнейшие'], ['A', 0.52, 'сильные'], ['B', 0.5, 'выше среднего'], ['C', 0.48, 'ниже среднего'], ['D', 0, 'слабые']];
  const ok = rows.filter((r) => r.n >= 30), few = rows.filter((r) => r.n < 30), map = MAPS.find((m) => m.id === model.maps[mi].id);
  return <main class="page meta"><header class="top"><div><h1>Мета по картам</h1><p>{num(model.maps[mi].n)} {plural(model.maps[mi].n, 'драфт', 'драфта', 'драфтов')} на карте. Процент: шанс взять матч при прочих равных.</p></div><MapSelect model={model} v={mi} set={set} /></header>
    <div class="metagrid">{map && <aside><MapBoard map={map} /></aside>}<div>{cut.map(([t, lo, name], k) => { const r = ok.filter((x) => x.win >= lo && (k === 0 || x.win < cut[k - 1][1])); return r.length ? <section key={t} class={'tier t' + t}><h2>{t}<small>{name}</small></h2><ul>{r.map((x) => <li key={x.id} title={`${num(x.n)} пиков, побед ${pct(x.wr)}, банов ${num(x.ban)}`}><Face id={x.id} /><b>{ru(x.id)}</b><span>{(x.win * 100).toFixed(1).replace('.', ',')}%</span><small>{num(x.n)}</small></li>)}</ul></section> : null; })}
      {few.length > 0 && <section class="tier few"><h2>?<small>мало данных, меньше 30 пиков</small></h2><ul>{few.map((x) => <li key={x.id}><Face id={x.id} dim /><b>{ru(x.id)}</b><small>{num(x.n)}</small></li>)}</ul></section>}</div></div></main>;
}
export function BrawlersPage({ model }: { model: Model }) {
  const [q, setQ] = useState(''), [id, setId] = useState<number | null>(null), [mi, setMi] = useState(() => firstMap(model));
  const entries = useMemo(() => brawlerEntries(model.ids), [model]), shown = q.trim() ? find(entries, q, 40).map((h) => h.key) : [...model.ids].sort((a, b) => ru(a).localeCompare(ru(b), 'ru'));
  const v = useMemo(() => viewFor(model, mi), [model, mi]);
  if (id === null || !model.ix.has(id)) return <main class="page"><header class="top"><h1>Бойцы</h1><input class="plain" value={q} placeholder="Имя бойца" aria-label="Имя бойца" onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && shown[0] !== undefined && setId(shown[0])} /></header><ul class="roster">{shown.map((x) => <li key={x}><button onClick={() => setId(x)}><Face id={x} /><b>{ru(x)}</b></button></li>)}</ul></main>;
  const i = model.ix.get(id)!, n = model.n, know = KNOW.get(id), map = MAPS.find((m) => m.id === model.maps[mi].id) ?? null, mode = model.modes.indexOf(v.mode);
  const vs = model.ids.map((x, j) => ({ x, z: v.mat[i * n + j], n: model.nVs[mode * n * n + i * n + j] })).filter((r) => r.x !== id && r.n >= 20).sort((a, b) => b.z - a.z);
  const wi = model.ids.map((x, j) => ({ x, z: v.syn[i * n + j], n: model.nWith[mode * n * n + i * n + j] })).filter((r) => r.x !== id && r.n >= 20).sort((a, b) => b.z - a.z);
  const onMaps = model.maps.map((m, k) => ({ m, k, t: tiers(model, k).find((t) => t.id === id)! })).filter((r) => r.t.n >= 30 && MAPS.some((x) => x.id === r.m.id)).sort((a, b) => b.t.z - a.t.z);
  const b = know && build({ map, mode: v.mode, self: know, foes: [], allies: [] }, catalogOf(model, id), null, title), st = model.stat[id];
  const List = ({ t, r }: { t: string; r: { x: number; z: number; n: number }[] }) => <section class="plist"><h2>{t}</h2>{r.length ? <ul>{r.map((y) => <li key={y.x}><button onClick={() => setId(y.x)}><Face id={y.x} /><b>{ru(y.x)}</b><span class={y.z >= 0 ? 'good' : 'bad'}>{pp(y.z)}</span><small>{num(y.n)}</small></button></li>)}</ul> : <p class="wait">Пока мало общих боёв.</p>}</section>;
  return <main class="page one"><header class="top"><button class="act ghost" onClick={() => setId(null)}>Все бойцы</button><MapSelect model={model} v={mi} set={setMi} /></header>
    <div class="hero"><Face id={id} size={112} /><div><h1>{ru(id)}</h1><p>{en(id)}{know && `, ${CLS_RU[know.cls]}`}</p>{st && <p>За раунд: {st[0].toFixed(1).replace('.', ',')} убийства, {st[1].toFixed(1).replace('.', ',')} смерти, {num(Math.round(st[2] / 100) * 100)} урона{st[3] > 3000 ? `, ${num(Math.round(st[3] / 100) * 100)} лечения` : ''}</p>}</div></div>
    <div class="cols"><List t="Кого контрит" r={vs.filter((x) => x.z > 0).slice(0, 8)} /><List t="Кто его контрит" r={vs.filter((x) => x.z < 0).reverse().slice(0, 8)} /><List t="С кем сильнее" r={wi.filter((x) => x.z > 0).slice(0, 8)} />
      <section class="plist"><h2>Лучшие карты</h2><ul>{onMaps.slice(0, 8).map((r) => <li key={r.k}><button onClick={() => setMi(r.k)}><span class={'mode m-' + r.m.mode} /><b>{mapRu(r.m.name)}</b><span class={r.t.z >= 0 ? 'good' : 'bad'}>{pct(r.t.win)}</span><small>{num(r.t.n)}</small></button></li>)}</ul></section></div>
    <p class="note">Матчапы и связки считаются отдельно от силы бойца, в режиме выбранной карты. Число справа: сколько общих боёв в данных.</p>
    {b && map && <section class="kit solo"><div><h3>Сборка на карте «{mapRu(map.name)}»</h3><dl><dt>Гаджет</dt><dd><b>{b.gadget.name}</b> {b.gadget.text}{b.gadget.why && <q>{b.gadget.why}</q>}</dd><dt>Пассивка</dt><dd><b>{b.star.name}</b> {b.star.text}{b.star.why && <q>{b.star.why}</q>}</dd><dt>Снаряжение</dt><dd>{b.gears.map((g) => g.name).join(', ')}</dd></dl><p class="note">Без составов это общий вариант. В драфте сборка учитывает врагов и союзников.</p></div></section>}</main>;
}
export async function fetchProfile(tag: string): Promise<Profile> {
  const r = await fetch(`${API}/player/${tag.slice(1)}`);
  if (r.status === 404) throw new Error('Игрока с таким тегом нет. Проверь тег в профиле игры.');
  if (r.status === 429) throw new Error('Слишком много запросов. Подожди минуту.');
  if (!r.ok) throw new Error('Сервер Brawl Stars не отвечает. Попробуй позже.');
  return { ...(await r.json()), fetched: Date.now() } as Profile;
}
export function AccountPage({ model, acc, setAcc, trial, setTrial }: { model: Model; acc: Accounts; setAcc: (a: Accounts) => void; trial: Set<number>; setTrial: (t: Set<number>) => void }) {
  const [busy, setBusy] = useState<number | null>(null), [err, setErr] = useState<[number, string] | null>(null), [show, setShow] = useState(false);
  const load = async (slot: number, text: string) => {
    const tag = cleanTag(text); if (!tag) return setErr([slot, 'Тег состоит из цифр 0, 2, 8, 9 и букв PYLQGRJCUV.']);
    setBusy(slot); setErr(null);
    try { const p = await fetchProfile(tag); const a: Accounts = slot === 0 ? { ...acc, mine: p } : { ...acc, mates: [0, 1].map((k) => (k === slot - 1 ? p : acc.mates[k] ?? null)) }; setAcc(a); }
    catch (e) { setErr([slot, (e as Error).message.includes('fetch') ? 'Нет связи с сервером профилей.' : (e as Error).message]); }
    setBusy(null);
  };
  const drop = (slot: number) => setAcc(slot === 0 ? { ...acc, mine: null } : { ...acc, mates: [0, 1].map((k) => (k === slot - 1 ? null : acc.mates[k] ?? null)) });
  const p = acc.mine;
  const up = useMemo(() => {
    if (!p) return null;
    const ready = model.ids.map((id) => ({ id, r: readiness(p, id, trial, !!catalogOf(model, id)?.hyperCharges?.length) }));
    const can = new Set(ready.filter((x) => x.r.playable && !x.r.trial).map((x) => x.id));
    // ценность: насколько чаще боец входит в лучшие варианты на картах сезона, чем то, что уже есть
    const gain = new Map<number, { v: number; maps: string[] }>();
    model.maps.forEach((m, mi) => {
      if (!MAPS.some((x) => x.id === m.id)) return;
      const t = tiers(model, mi).filter((x) => x.n >= 30), mine = t.filter((x) => can.has(x.id)), bar = mine[Math.min(5, mine.length - 1)]?.z ?? -0.2;
      for (const x of t) if (!can.has(x.id) && x.z > bar) { const g = gain.get(x.id) ?? { v: 0, maps: [] }; g.v += x.z - bar; if (g.maps.length < 3) g.maps.push(mapRu(m.name)); gain.set(x.id, g); }
    });
    const todo = [...gain].sort((a, b) => b[1].v - a[1].v).slice(0, 6).map(([id, g]) => ({ id, ...g, r: ready.find((x) => x.id === id)!.r }));
    const polish = ready.filter((x) => x.r.playable && !x.r.trial && x.r.missing.length).map((x) => ({ ...x, s: model.maps.reduce((a, _, mi) => Math.max(a, model.pick[mi][model.ix.get(x.id)!] >= 30 ? model.str[mi][model.ix.get(x.id)!] : -9), -9) })).sort((a, b) => b.s - a.s).slice(0, 6);
    return { can, todo, polish };
  }, [p, model, trial]);
  if (!API) return <main class="page"><h1>Мой аккаунт</h1><p class="lead">Подключение аккаунта ещё не настроено: нужен сервер профилей на Cloudflare. Драфт, мета и сборки работают без него.</p></main>;
  return <main class="page acc"><header class="top"><div><h1>Мой аккаунт</h1><p>Нужен только тег из профиля игры, пароль не нужен. Тег хранится в этом браузере.</p></div></header>
    {[0, 1, 2].map((slot) => { const pr = slot === 0 ? acc.mine : acc.mates[slot - 1]; return <form key={slot} class="tag" onSubmit={(e) => { e.preventDefault(); void load(slot, (e.currentTarget.elements.namedItem('tag') as HTMLInputElement).value); }}>
      <label>{slot === 0 ? 'Твой тег' : `Тиммейт ${slot}, если играете вместе`}<input name="tag" placeholder="#2PP0LYQ" key={pr?.tag ?? ''} defaultValue={pr?.tag ?? ''} autocapitalize="characters" autocomplete="off" spellcheck={false} /></label>
      <button class="act" disabled={busy !== null}>{busy === slot ? 'Загружаю…' : pr ? 'Обновить' : 'Подключить'}</button>{pr && <button type="button" class="act ghost" onClick={() => drop(slot)}>Отключить</button>}
      {pr && <p class="got">{pr.name}, {num(pr.trophies)} кубков{pr.rankedElo ? `, ${num(pr.rankedElo)} Elo` : ''}. Бойцов силы 11: {pr.brawlers.filter((b) => b.power >= 11).length}</p>}{err?.[0] === slot && <p class="err" role="alert">{err[1]}</p>}</form>; })}
    {up && p && <><section class="plist"><h2>Что качать дальше</h2><p class="sub">Кто сильнее всего добавит вариантов на картах сезона. Сейчас тебе доступно {up.can.size}.</p><ul>{up.todo.map((x) => <li key={x.id} class="row"><Face id={x.id} /><span><b>{ru(x.id)}</b><small>{x.maps.join(', ')}</small></span><em>{x.r.missing.join(', ')}</em></li>)}</ul></section>
      <section class="plist"><h2>Что докупить сильным бойцам</h2><ul>{up.polish.map((x) => <li key={x.id} class="row"><Face id={x.id} /><span><b>{ru(x.id)}</b></span><em>{x.r.missing.join(', ')}</em></li>)}</ul></section></>}
    <section class="plist"><h2>Бесплатные бойцы сезона</h2><p class="sub">{trial.size ? 'Они доступны всем в полной прокачке. Если список неверный, поправь.' : 'Пока не определены по боям. Отметь их сам по экрану игры.'}</p><div class="chips">{[...trial].map((id) => <span key={id}>{ru(id)}</span>)}<button class="act ghost" onClick={() => setShow(!show)}>{show ? 'Готово' : 'Изменить'}</button></div>
      {show && <ul class="roster small">{model.ids.map((id) => <li key={id}><button class={trial.has(id) ? 'on' : ''} aria-pressed={trial.has(id)} onClick={() => { const t = new Set(trial); t.has(id) ? t.delete(id) : t.add(id); setTrial(t); store.set('bs-trial', [...t]); }}><Face id={id} /><b>{ru(id)}</b></button></li>)}</ul>}</section>
    <p class="note">Поправки за прокачку и опыт это оценка, они ограничены и показаны в причинах совета.</p></main>;
}
export function AboutPage({ model }: { model: Model }) {
  const { info } = model, t = info.test, R: Record<string, string> = { masters: 'Мастер и выше', legendary: 'Легендарный', mythic: 'Мифический', diamond: 'Алмаз' };
  const max = Math.max(...Object.values(info.byRank));
  return <main class="page about"><h1>О данных</h1>
    <p class="lead">{num(info.sets)} {plural(info.sets, 'ранговый драфт', 'ранговых драфта', 'ранговых драфтов')} с {new Date(info.from).toLocaleDateString('ru-RU')} по {new Date(info.to).toLocaleDateString('ru-RU')}. Обновлено {new Date(model.built).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.</p>
    <section class="plist"><h2>По рангам</h2>{Object.entries(R).map(([k, n]) => <div key={k} class="barrow"><span>{n}</span><i><u style={{ width: `${((info.byRank[k] ?? 0) / max) * 100}%` }} /></i><b>{num(info.byRank[k] ?? 0)}</b></div>)}</section>
    <section class="plist"><h2>Насколько модель угадывает</h2><p>Проверка на {num(t.n)} драфтах, которых модель не видела. Она назвала победителя в <b>{(t.model.acc * 100).toFixed(1).replace('.', ',')}%</b> случаев. Простой вариант (только сила бойцов на карте) даёт {(t.base.acc * 100).toFixed(1).replace('.', ',')}%. Монетка даёт 50%.</p><p>Драфт решает не всё: важнее, кто как играет. Проценты в советах показывают небольшое преимущество, а не гарантию.</p>
      {t.calib.length > 0 && <table><caption>Можно ли верить процентам</caption><thead><tr><th>Модель говорила</th><th>Побед на деле</th><th>Драфтов</th></tr></thead><tbody>{t.calib.map((c) => <tr key={c.said}><td>{pct(c.said)}</td><td>{pct(c.was)}</td><td>{num(c.n)}</td></tr>)}</tbody></table>}</section>
    <section class="plist"><h2>Откуда всё берётся</h2><p>Бои, баны и профили: официальный API Brawl Stars. Сайт сам обходит логи игроков от алмаза и выше и сам считает мету, контрпики и связки. Раунды одного матча считаются одним драфтом. Теги игроков не хранятся.</p><p>Если бойца на карте почти не берут, модель немного снижает его оценку. Вес этого сигнала подобран по данным и заметно улучшил точность.</p><p>Бои до последнего баланса{model.patch ? ` (${new Date(model.patch.date).toLocaleDateString('ru-RU')})` : ''} почти не учитываются. Кто пикал первым, API не сообщает, поэтому преимущество первого пика не оценивается.</p><p>Сборки рассчитаны по механике: какой гаджет стоял в бою, API не сообщает. Механика бойцов и русские названия карт: вики Brawl Stars (CC BY-SA), проверено 29.11.2026. Портреты: BrawlAPI. Карты нарисованы по клеткам.</p></section>
    <p class="note">Этот материал неофициальный и не одобрен Supercell. Подробнее в <a href="https://www.supercell.com/fan-content-policy" target="_blank" rel="noreferrer">правилах Supercell о фан-контенте</a>.</p></main>;
}
