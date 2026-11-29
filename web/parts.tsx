import { useState } from 'preact/hooks';
import type { GameMap } from '../engine/knowledge.ts';
import { img, ru } from './data.ts';

export function Face({ id, size, dim }: { id: number; size?: number; dim?: boolean }) {
  const [bad, setBad] = useState(false);
  return <span class={'face' + (dim ? ' dim' : '')} style={size ? { width: size, height: size } : undefined}>
    {bad ? <b>{ru(id).slice(0, 2)}</b> : <img src={img(id)} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} />}
  </span>;
}
const FILL: Record<string, string> = { '#': 'var(--wall)', b: 'var(--bush)', w: 'var(--water)', g: 'var(--goal)' };
/** Все карты рисуем сами из клеток, поэтому тема одна на всех. */
export function MapBoard({ map, us = [], them = [] }: { map: GameMap; us?: (number | null)[]; them?: (number | null)[] }) {
  const cells = [];
  for (let r = 0; r < 33; r++) for (let c = 0; c < 21; c++) {
    const t = map.grid[r][c]; if (t === '.') continue;
    if (t === '#') cells.push(<g key={r * 21 + c}><rect x={c} y={r - 0.28} width={1.01} height={1.28} fill="var(--wall-side)" /><rect x={c} y={r - 0.28} width={1.01} height={0.86} fill={FILL[t]} /></g>);
    else cells.push(<rect key={r * 21 + c} x={c} y={r} width={1.02} height={1.02} fill={FILL[t]} />);
  }
  const mid = (map.mode === 'heist') ? [[10.5, 3.2], [10.5, 29.8]] : [];
  const spots = [5, 10.5, 16];
  return <svg class="board" viewBox="-0.5 -2.6 22 38.2" role="img" aria-label={'Карта ' + map.name}>
    <rect x="0" y="0" width="21" height="33" fill="var(--floor)" />
    {Array.from({ length: 33 }, (_, r) => <rect key={'s' + r} x={0} y={r} width={21} height={1} fill="var(--floor2)" opacity={r % 2 ? 0.5 : 0} />)}
    {cells}
    {map.zones?.map(([x, y]) => <circle key={x + '-' + y} cx={x + 0.5} cy={y + 0.5} r={3.3} fill="var(--mango)" fill-opacity={0.22} stroke="var(--mango)" stroke-width={0.25} />)}
    {mid.map(([x, y]) => <rect key={y} x={x - 1.1} y={y - 1} width={2.2} height={2} rx={0.4} fill={y < 16 ? 'var(--them)' : 'var(--us)'} />)}
    {map.mode === 'gemGrab' && <path d="M10.5 14.9 12 16.5 10.5 18.1 9 16.5Z" fill="#B44BE0" stroke="#fff" stroke-width={0.2} />}
    {map.mode === 'brawlBall' && <circle cx={10.5} cy={16.5} r={0.9} fill="#fff" stroke="#333" stroke-width={0.2} />}
    {map.mode === 'bounty' && <path d="M10.5 15.1l.5 1 1.1.1-.8.8.2 1.1-1-.5-1 .5.2-1.1-.8-.8 1.1-.1z" fill="var(--mango)" />}
    {[...them.map((id, i) => ({ id, i, y: 0, c: 'var(--them)' })), ...us.map((id, i) => ({ id, i, y: 33, c: 'var(--us)' }))].map(({ id, i, y, c }) =>
      <g key={c + i} transform={`translate(${spots[i]} ${y})`}><circle r={2.1} fill={id === null ? 'var(--table)' : 'var(--raised)'} stroke={c} stroke-width={0.35} stroke-dasharray={id === null ? '0.7 0.5' : undefined} />
        {id !== null && <image href={img(id)} x={-1.75} y={-1.75} width={3.5} height={3.5} style={{ clipPath: 'circle(1.75px)' }} />}</g>)}
  </svg>;
}
export const Icon = ({ d }: { d: string }) => <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
