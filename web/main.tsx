import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import '@fontsource/dela-gothic-one/cyrillic-400.css';
import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource/golos-text/cyrillic-400.css';
import '@fontsource/golos-text/latin-400.css';
import '@fontsource/golos-text/cyrillic-600.css';
import '@fontsource/golos-text/latin-600.css';
import './style.css';
import type { Model } from '../engine/model.ts';
import { L, lang, setLang, type Lang } from '../engine/i18n.ts';
import { loadModel, locale, raw } from './data.ts';
import { DraftPage, type Accounts } from './draft.tsx';
import { AccountPage, BrawlersPage, Footer, MetaPage, type BrawlerPlace, type MetaPlace } from './pages.tsx';
import { startGlow } from './glow.ts';
import { API } from './config.ts';
import { store } from './state.ts';
import { useStats } from './history.ts';
import { useWatch } from './capture.ts';

type Tab = 'draft' | 'meta' | 'brawlers' | 'account';
const tabs = (): [Tab, string][] => [['draft', L('Драфт', 'Draft')], ['meta', L('Мета', 'Meta')], ['brawlers', L('Бойцы', 'Brawlers')], ['account', L('Аккаунт', 'Account')]];
const applyLang = (l: Lang) => {
  setLang(l); document.documentElement.lang = l; document.title = L('Пики Brawl Stars', 'Brawl Stars Picks');
  document.querySelector('meta[name=description]')?.setAttribute('content', L('Подсказки пиков, банов и сборок для рангового режима Brawl Stars.', 'Pick, ban and build advice for Brawl Stars Ranked.'));
};
applyLang(store.get<Lang>('bs-lang', 'ru') === 'en' ? 'en' : 'ru');

function App() {
  const [model, setModel] = useState<Model | null>(null), [err, setErr] = useState(false), [tab, setTab] = useState<Tab>('draft'), [l, setL] = useState<Lang>(lang);
  const [acc, setAccState] = useState<Accounts>(() => store.get('bs-acc', { mine: null, mates: [null, null] }));
  const [trial, setTrial] = useState<Set<number>>(new Set());
  const [meta, setMeta] = useState<MetaPlace>({ mi: null, y: 0 }), [brawler, setBrawler] = useState<BrawlerPlace>({ id: null, mi: null, from: false });
  const st = useStats(model, acc.mine?.tag ?? null);
  // на экране начался новый драфт: показываем его, с какой бы страницы ни смотрели
  const { seen } = useWatch(), epoch = seen?.epoch ?? 0;
  useEffect(() => { if (epoch) { setTab('draft'); scrollTo(0, 0); } }, [epoch]);
  const load = () => { setErr(false); loadModel().then((m) => { setModel(m); setTrial(new Set(store.get<number[]>('bs-trial', m.trial))); }).catch(() => setErr(true)); };
  useEffect(load, []);
  const setAcc = (a: Accounts) => { setAccState(a); store.set('bs-acc', a); };
  const swap = (to: Lang) => { applyLang(to); store.set('bs-lang', to); setL(to); };
  const stale = model && Date.now() - Date.parse(model.built) > 36 * 3600e3;
  const toggle = <div class="lang" role="group" aria-label={L('Язык', 'Language')}><u class={l} />{(['ru', 'en'] as const).map((x) => <button key={x} class={l === x ? 'on' : ''} aria-pressed={l === x} lang={x} onClick={() => swap(x)}>{x === 'ru' ? 'RU' : 'ENG'}</button>)}</div>;
  if (err) return <div class="splash"><h1>{L('Данные не загрузились', 'The data did not load')}</h1><p>{L('Проверь интернет и попробуй ещё раз.', 'Check your connection and try again.')}</p><button class="act" onClick={load}>{L('Загрузить снова', 'Load again')}</button></div>;
  if (!model) return <div class="splash"><p>{L('Загружаю данные боёв…', 'Loading battle data…')}</p></div>;
  return <><div class="top-bar"><nav aria-label={L('Разделы', 'Sections')}>{tabs().map(([k, n]) => <button key={k} class={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => { if (k === 'meta') setMeta((m) => ({ ...m, y: 0 })); setTab(k); scrollTo(0, 0); }}>{n}{k === 'account' && API && acc.mine ? <i aria-label={L('подключён', 'connected')} /> : null}</button>)}</nav>{toggle}</div>
    {stale && <p class="stale" role="status">{L(`Данные старые: от ${new Date(model.built).toLocaleDateString(locale())}. Советы могут отставать от меты.`, `The data is old: ${new Date(model.built).toLocaleDateString(locale())}. Advice may lag behind the meta.`)}</p>}
    <div class="view" key={tab}>
      {tab === 'draft' ? <DraftPage model={model} raw={raw} acc={acc} trial={trial} st={st} openAccount={API ? () => setTab('account') : null} /> : tab === 'meta' ? <MetaPage model={model} mine={acc.mine} trial={trial} st={st} place={meta} setPlace={setMeta} open={(id, mi) => { setBrawler({ id, mi, from: true }); setTab('brawlers'); scrollTo(0, 0); }} /> : tab === 'brawlers' ? <BrawlersPage model={model} place={brawler} setPlace={setBrawler} backToMeta={() => { setBrawler({ ...brawler, from: false }); setTab('meta'); }} /> : <AccountPage model={model} acc={acc} st={st} setAcc={setAcc} trial={trial} setTrial={setTrial} />}
      {tab !== 'draft' && <Footer />}</div></>;
}
startGlow();
render(<App />, document.getElementById('app')!);
if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('./sw.js');
