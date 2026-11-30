import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameMap } from '../engine/knowledge.ts';
import type { Side } from '../engine/draft.ts';
import { entry, find } from '../engine/search-text.ts';
import { MAPS_RU, MODES_RU } from '../knowledge/names.ts';
import { L } from '../engine/i18n.ts';
import { mapName, modeName, seasonMaps } from './data.ts';
import type { Model } from '../engine/model.ts';
import { Icon, mapImg } from './parts.tsx';
import type { Act, DraftState } from './state.ts';

type Dispatch = (a: Act) => void;
const coinText = (s: Side) => (s === 'us' ? L('Первыми идём мы, синие', 'We go first, blue') : L('Первым идёт соперник, красные', 'The enemy goes first, red'));
const coinSrc = (s: Side) => `./coin-${s}.png`;

/** Второй экран: какая монетка выпала в игре. */
export function CoinScreen({ map, act }: { map: GameMap; act: Dispatch }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.key === 'Escape' || e.key === 'Backspace') && !e.metaKey && !e.ctrlKey) { e.preventDefault(); act({ t: 'toMap' }); } };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  return <main class="coins" aria-label={L('Какая команда идёт первой', 'Which team goes first')}>
    {(['them', 'us'] as const).map((s) => <button key={s} class="coin" aria-label={coinText(s)} title={coinText(s)} onClick={() => act({ t: 'coin', v: s })}><img src={coinSrc(s)} width={308} height={308} alt="" draggable={false} /></button>)}
    <button class="picked" title={L('Выбрать другую карту', 'Choose another map')} onClick={() => act({ t: 'toMap' })}><span class="thumb"><img src={mapImg(map.id)} alt="" draggable={false} /></span><b>{mapName(map.name)}</b></button>
  </main>;
}

/** Первый экран: поиск карты. Печатать можно сразу, список под полем свой. */
export function MapSearch({ model, s, act }: { model: Model; s: DraftState; act: Dispatch }) {
  const maps = useMemo(() => seasonMaps(model), [model]);
  return <MapPicker maps={maps} onPick={(m) => act({ t: 'map', id: m.id })}>
    {s.coin && <button class="coin small" aria-label={L('Сменить монетку', 'Change the coin')} title={coinText(s.first)} onClick={() => act({ t: 'toCoin' })}><img src={coinSrc(s.first)} width={308} height={308} alt="" draggable={false} /></button>}
  </MapPicker>;
}

/** Поиск карты со своим списком: общий для драфта и меты. initial — буква, с которой начали печатать. */
export function MapPicker({ maps, onPick, initial = '', children }: { maps: GameMap[]; onPick: (m: GameMap) => void; initial?: string; children?: ComponentChildren }) {
  const [q, setQ] = useState(initial), [open, setOpen] = useState(false), [cur, setCur] = useState(0);
  const ref = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null), box = useRef<HTMLDivElement>(null);
  const entries = useMemo(() => maps.map((m) => entry(m.id, m.name, MAPS_RU[m.name], MODES_RU[m.mode], m.mode.replace(/[A-Z]/, ' $&'))), [maps]);
  const shown = useMemo<GameMap[]>(() => (q.trim() ? find(entries, q, 24).map((h) => maps.find((m) => m.id === h.key)!) : maps), [q, entries, maps]);
  const show = open || q.trim() !== '';
  const pick = (m: GameMap | undefined) => { if (m) onPick(m); };
  useEffect(() => { const i = ref.current; i?.focus({ preventScroll: true }); i?.setSelectionRange(i.value.length, i.value.length); }, []);
  useEffect(() => setCur(0), [q]);
  useEffect(() => { if (show) list.current?.children[cur]?.scrollIntoView({ block: 'nearest' }); }, [cur, show]);
  useEffect(() => {
    // фокус мог уйти на меню или фон: любая буква возвращает его в поле, и сама буква не теряется
    const key = (e: KeyboardEvent) => {
      if (document.activeElement === ref.current || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.key.length === 1 && /[\p{L}\d'[\];,.`]/u.test(e.key)) || e.key === 'ArrowDown') ref.current?.focus({ preventScroll: true });
    };
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('keydown', key); addEventListener('pointerdown', out);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', out); };
  }, []);
  return <main class="mapsearch">
    <h1>{L('Какая карта выпала?', 'Which map is it?')}</h1>
    <div class="combo" ref={box}>
      <label class="field"><Icon d="M10 3a7 7 0 1 0 4.3 12.5l5 5 1.4-1.4-5-5A7 7 0 0 0 10 3Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" />
        <input ref={ref} value={q} placeholder={L('Название карты или режим', 'Map name or mode')} role="combobox" aria-label={L('Название карты или режим', 'Map name or mode')} aria-expanded={show} aria-controls="maplist" aria-activedescendant={show && shown[cur] ? `map-${shown[cur].id}` : undefined}
          autocomplete="off" autocorrect="off" spellcheck={false} enterkeyhint="go" onClick={() => setOpen(true)} onInput={(e) => setQ(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); show ? setCur((c) => Math.min(shown.length - 1, c + 1)) : setOpen(true); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); if (show) pick(shown[cur]); }
            else if (e.key === 'Escape') { if (show) { setQ(''); setOpen(false); } }
          }} /></label>
      {show && (shown.length ? <ul id="maplist" class="drop" role="listbox" aria-label={L('Карты', 'Maps')} ref={list}>{shown.map((m, i) =>
        <li key={m.id} id={`map-${m.id}`} role="option" aria-selected={i === cur} class={i === cur ? 'on' : ''} onPointerMove={() => i !== cur && setCur(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(m)}>
          <span class="thumb"><img src={mapImg(m.id)} alt="" loading="lazy" draggable={false} /></span><span class="txt"><b>{mapName(m.name)}</b></span><span class="md"><span class={'mode m-' + m.mode} />{modeName(m.mode)}</span></li>)}</ul>
        : <p class="drop none">{L('Такой карты в этом сезоне нет. Попробуй название режима.', 'No such map this season. Try a mode name.')}</p>)}
    </div>
    {children}
  </main>;
}
