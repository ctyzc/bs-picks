import { useState } from 'preact/hooks';
import type { GameMap } from '../engine/knowledge.ts';
import { L } from '../engine/i18n.ts';
import { dec, img, mapUrl, nm } from './data.ts';

export function Face({ id, size, dim }: { id: number; size?: number; dim?: boolean }) {
  const [bad, setBad] = useState(false);
  return <span class={'face' + (dim ? ' dim' : '')} style={size ? { width: `${size}px`, height: `${size}px` } : undefined}>
    {bad ? <b>{nm(id).slice(0, 2)}</b> : <img src={img(id)} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} />}
  </span>;
}
export const mapImg = mapUrl;
/** Картинка карты (Brawlify CDN, все в одной теме); в драфте поверх стоят портреты команд. */
export function MapBoard({ map, us, them }: { map: GameMap; us?: (number | null)[]; them?: (number | null)[] }) {
  if (!us || !them) return <img class="board" src={mapImg(map.id)} width={690} height={1050} alt="" loading="lazy" draggable={false} />;
  const spots = [165, 345, 525];
  return <svg class="board" viewBox="0 -40 690 1130" role="img" aria-label={L('Карта и составы', 'Map and teams')}>
    <image href={mapImg(map.id)} x={0} y={0} width={690} height={1050} />
    {[...them.map((id, i) => ({ id, i, y: 30, c: 'var(--them)' })), ...us.map((id, i) => ({ id, i, y: 1020, c: 'var(--us)' }))].map(({ id, i, y, c }) =>
      <g key={c + i} transform={`translate(${spots[i]} ${y})`}><circle r={62} fill="var(--table)" fill-opacity={id === null ? 0.72 : 1} stroke={c} stroke-width={9} stroke-dasharray={id === null ? '18 14' : undefined} />
        {id !== null && <image href={img(id)} x={-54} y={-54} width={108} height={108} style={{ clipPath: 'circle(54px)' }} />}</g>)}
  </svg>;
}
export const Icon = ({ d }: { d: string }) => <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
/** Стрелка недели. Есть только там, где изменение больше случайного. */
export const Trend = ({ v }: { v: number }) => (v ? <span class={'trend ' + (v > 0 ? 'up' : 'down')} title={L(`за неделю ${v > 0 ? '+' : '−'}${dec(Math.abs(v))} п. п.`, `${v > 0 ? '+' : '−'}${dec(Math.abs(v))} pp this week`)} aria-label={v > 0 ? L('растёт', 'rising') : L('падает', 'falling')}>{v > 0 ? '▲' : '▼'}</span> : null);
