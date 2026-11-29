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
import { loadModel, raw } from './data.ts';
import { DraftPage, type Accounts } from './draft.tsx';
import { AboutPage, AccountPage, BrawlersPage, MetaPage } from './pages.tsx';
import { API } from './config.ts';
import { store } from './state.ts';

const TABS = [['draft', 'Драфт'], ['meta', 'Мета'], ['brawlers', 'Бойцы'], ['account', 'Аккаунт'], ['about', 'О данных']] as const;
type Tab = (typeof TABS)[number][0];
function App() {
  const [model, setModel] = useState<Model | null>(null), [err, setErr] = useState(false), [tab, setTab] = useState<Tab>('draft');
  const [acc, setAccState] = useState<Accounts>(() => store.get('bs-acc', { mine: null, mates: [null, null] }));
  const [trial, setTrial] = useState<Set<number>>(new Set());
  const load = () => { setErr(false); loadModel().then((m) => { setModel(m); setTrial(new Set(store.get<number[]>('bs-trial', m.trial))); }).catch(() => setErr(true)); };
  useEffect(load, []);
  const setAcc = (a: Accounts) => { setAccState(a); store.set('bs-acc', a); };
  const stale = model && Date.now() - Date.parse(model.built) > 36 * 3600e3;
  if (err) return <div class="splash"><h1>Данные не загрузились</h1><p>Проверь интернет и попробуй ещё раз.</p><button class="act" onClick={load}>Загрузить снова</button></div>;
  if (!model) return <div class="splash"><p>Загружаю данные боёв…</p></div>;
  return <><nav aria-label="Разделы">{TABS.map(([k, n]) => <button key={k} class={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => { setTab(k); scrollTo(0, 0); }}>{n}{k === 'account' && API && acc.mine ? <i aria-label="подключён" /> : null}</button>)}</nav>
    {stale && <p class="stale" role="status">Данные старые: от {new Date(model.built).toLocaleDateString('ru-RU')}. Советы могут отставать от меты.</p>}
    {tab === 'draft' ? <DraftPage model={model} raw={raw} acc={acc} trial={trial} openAccount={API ? () => setTab('account') : null} /> : tab === 'meta' ? <MetaPage model={model} /> : tab === 'brawlers' ? <BrawlersPage model={model} /> : tab === 'account' ? <AccountPage model={model} acc={acc} setAcc={setAcc} trial={trial} setTrial={setTrial} /> : <AboutPage model={model} />}</>;
}
render(<App />, document.getElementById('app')!);
if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('./sw.js');
