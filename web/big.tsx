// Крупный вид драфта: читается с метра, без мыши.
import type { ComponentChildren } from 'preact';
import { L } from '../engine/i18n.ts';
import { nm, pct1 } from './data.ts';
import { Face } from './parts.tsx';
import type { DraftState } from './state.ts';
export interface Tip { id: number; win?: number; why?: ComponentChildren }
const Row = ({ ids, cls }: { ids: (number | null)[]; cls: string }) => <span class={'bl ' + cls}>{ids.map((id, i) => (id === null ? <i key={i} /> : <Face key={i} id={id} />))}</span>;
export function Big({ s, hot, title, note, tips, onPick, children }: { s: DraftState; hot: boolean; title: string; note?: string; tips: Tip[]; onPick?: (id: number) => void; children?: ComponentChildren }) {
  return <section class={'big' + (hot ? ' hot' : '')} aria-label={L('Крупный вид', 'Large view')}>
    <header><h2 aria-live="assertive">{title}</h2></header>
    {note && <p>{note}</p>}
    {tips.length > 0 && <ol>{tips.slice(0, 3).map((t, k) => { const body = <><Face id={t.id} /><span><b>{nm(t.id)}</b>{t.why}</span>{t.win !== undefined && <strong>{pct1(t.win)}</strong>}</>; return <li key={t.id} class={k ? '' : 'first'}>{onPick ? <button onClick={() => onPick(t.id)}>{body}</button> : <div>{body}</div>}</li>; })}</ol>}
    {children}
    <footer><span><small>{L('Наши', 'Ours')}</small><Row ids={s.bansDone ? s.us : s.bans.slice(0, 3)} cls={s.bansDone ? 'us' : 'ban'} /></span><span><small>{L('Соперник', 'Enemy')}</small><Row ids={s.bansDone ? s.them : s.bans.slice(3)} cls={s.bansDone ? 'them' : 'ban'} /></span></footer>
  </section>;
}
