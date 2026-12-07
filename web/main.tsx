import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import '@fontsource/dela-gothic-one/cyrillic-400.css';
import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource/golos-text/cyrillic-400.css';
import '@fontsource/golos-text/latin-400.css';
import '@fontsource/golos-text/cyrillic-600.css';
import '@fontsource/golos-text/latin-600.css';
import './style.css';
import type { Model } from '../engine/model.ts';
import { L, lang, names, setLang, setNames, type Lang } from '../engine/i18n.ts';
import { avatar, loadModel, locale, raw } from './data.ts';
import { loadTrial } from './trial.ts';
import { AccountPage, BrawlersPage, fetchProfile, Footer, MetaPage, StatsPage, type Accounts, type BrawlerPlace, type MetaPlace } from './pages.tsx';
import { useAuth } from './auth.tsx';
import { replaceMarks, useMarks } from './marks.ts';
import { replaceFavs, useFavs } from './favs.ts';
import { startGlow } from './glow.ts';
import { API } from './config.ts';
import { store } from './state.ts';
import { useStats } from './history.ts';

type Tab = 'meta' | 'brawlers' | 'stats' | 'settings';
const tabs = (): [Tab, string][] => [['meta', L('Мета', 'Meta')], ['brawlers', L('Бойцы', 'Brawlers')], ['stats', L('Статистика', 'Stats')], ['settings', L('Настройки', 'Settings')]];
const applyLang = (l: Lang) => {
  setLang(l); document.documentElement.lang = l; document.title = L('Пики Brawl Stars', 'Brawl Stars Picks');
  document.querySelector('meta[name=description]')?.setAttribute('content', L('Подсказки пиков, банов и сборок для рангового режима Brawl Stars.', 'Pick, ban and build advice for Brawl Stars Ranked.'));
};
applyLang(store.get<Lang>('bs-lang', 'ru') === 'en' ? 'en' : 'ru');
// названия по умолчанию на языке подсказок, пока их не выбрали отдельно
setNames(((n) => (n === 'en' || n === 'ru' ? n : lang))(store.get<unknown>('bs-names', null)));
// драфта на сайте больше нет: старые ссылки открывают мету, его данные в браузере не нужны
if (/^#(d=|draft)/.test(location.hash)) history.replaceState(null, '', location.href.split('#')[0]);
for (const k of ['bs-draft', 'bs-results', 'bs-auto', 'bs-scan', 'bs-big', 'bs-sound']) try { localStorage.removeItem(k); } catch { /* приватный режим */ }

function App() {
  const [model, setModel] = useState<Model | null>(null), [err, setErr] = useState(false), [tab, setTab] = useState<Tab>('meta'), [l, setL] = useState<Lang>(lang);
  const [acc, setAccState] = useState<Accounts>(() => store.get('bs-acc', { mine: null, mates: [null, null] }));
  const [trial, setTrial] = useState<Set<number>>(new Set());
  const [meta, setMeta] = useState<MetaPlace>({ mi: null, y: 0 }), [brawler, setBrawler] = useState<BrawlerPlace>({ id: null, mi: null, from: false });
  const st = useStats(model, acc.mine?.tag ?? null);
  const load = () => { setErr(false); loadModel().then((m) => { setModel(m); setTrial(loadTrial(m.trial)); }).catch(() => setErr(true)); };
  useEffect(load, []);
  const setAcc = (a: Accounts) => { setAccState(a); store.set('bs-acc', a); };
  const [nl, setNl] = useState<Lang>(names);
  const swap = (to: Lang) => { applyLang(to); store.set('bs-lang', to); setL(to); };
  const swapNames = (to: Lang) => { setNames(to); store.set('bs-names', to); setNl(to); };
  const marks = useMarks(), favs = useFavs(), accRef = useRef(acc); accRef.current = acc;
  const histKey = store.get<string>('bs-key', '');
  const auth = useAuth({ tag: acc.mine?.tag ?? null, key: /^[0-9a-f]{32}$/.test(histKey) ? histKey : null, marks, favs, ui: l, names: nl, trial: null }, async (d) => {
    if (d.ui) swap(d.ui); if (d.names) swapNames(d.names);
    replaceMarks(d.marks); replaceFavs(d.favs);
    // ключ истории раньше тега: тогда история боёв на этом устройстве откроется как своя
    if (d.key) store.set('bs-key', d.key);
    if (d.tag && d.tag !== accRef.current.mine?.tag) { try { const p = await fetchProfile(d.tag); setAcc({ ...accRef.current, mine: p }); void st.enable(p.tag); } catch { /* профиль подтянется, когда появится связь */ } }
  });
  // старый профиль тихо обновляем раз в час: новая аватарка, новые бойцы 11 силы
  useEffect(() => {
    const p = acc.mine; if (!API || !p || Date.now() - (p.fetched ?? 0) < 3600e3) return;
    fetchProfile(p.tag).then((n) => { if (accRef.current.mine?.tag === n.tag) setAcc({ ...accRef.current, mine: n }); }).catch(() => { /* попробуем в следующий раз */ });
  }, []);
  const stale = model && Date.now() - Date.parse(model.built) > 36 * 3600e3;
  if (err) return <div class="splash"><h1>{L('Данные не загрузились', 'The data did not load')}</h1><p>{L('Проверь интернет и попробуй ещё раз.', 'Check your connection and try again.')}</p><button class="act" onClick={load}>{L('Загрузить снова', 'Load again')}</button></div>;
  if (!model) return <div class="splash"><p>{L('Загружаю данные боёв…', 'Loading battle data…')}</p></div>;
  return <><div class="top-bar"><button class="logo" title={L('К выбору карты', 'Back to map choice')} aria-label={L('К выбору карты', 'Back to map choice')} onClick={() => { setMeta({ mi: null, y: 0 }); setTab('meta'); scrollTo(0, 0); }}><img src="logo.png" width={40} height={40} alt="" draggable={false} /></button><nav aria-label={L('Разделы', 'Sections')}>{tabs().map(([k, n]) => <button key={k} class={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => { if (k === 'meta') setMeta({ mi: null, y: 0 }); setTab(k); scrollTo(0, 0); }}>{n}{k === 'settings' && API && acc.mine ? acc.mine.icon ? <img class="ava" src={avatar(acc.mine.icon)} alt={acc.mine.name} width={20} height={20} /> : <i aria-label={L('подключён', 'connected')} /> : null}</button>)}</nav><div id="bar-end" /></div>
    {stale && <p class="stale" role="status">{L(`Данные старые: от ${new Date(model.built).toLocaleDateString(locale())}. Советы могут отставать от меты.`, `The data is old: ${new Date(model.built).toLocaleDateString(locale())}. Advice may lag behind the meta.`)}</p>}
    <div class="view" key={tab + l + nl}>
      {tab === 'meta' ? <MetaPage model={model} mine={acc.mine} trial={trial} st={st} place={meta} setPlace={setMeta} open={(id, mi) => { setBrawler({ id, mi, from: true }); setTab('brawlers'); scrollTo(0, 0); }} /> : tab === 'brawlers' ? <BrawlersPage model={model} place={brawler} setPlace={setBrawler} backToMeta={() => { setBrawler({ ...brawler, from: false }); setTab('meta'); }} /> : tab === 'stats' ? <StatsPage model={model} acc={acc} st={st} trial={trial} toSettings={() => { setTab('settings'); scrollTo(0, 0); }} /> : <AccountPage model={model} acc={acc} st={st} setAcc={setAcc} trial={trial} setTrial={setTrial} langs={{ ui: l, names: nl, setUi: swap, setNames: swapNames }} auth={auth} />}
      <Footer /></div></>;
}
startGlow();
render(<App />, document.getElementById('app')!);
if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('./sw.js');
