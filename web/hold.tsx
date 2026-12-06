// Меню бойца по правой кнопке мыши или долгому нажатию пальцем.
import { useEffect, useRef, useState } from 'preact/hooks';
import { nm } from './data.ts';

export interface Spot { id: number; x: number; y: number }
const HOLD_MS = 450, SLIP = 10;

/** bind(id) раздаётся кнопкам бойцов. Обычное нажатие работает как раньше; после долгого клик гасится. */
export function useHold() {
  const [spot, setSpot] = useState<Spot | null>(null);
  const timer = useRef(0), start = useRef<[number, number] | null>(null), fired = useRef(false);
  const stop = () => { clearTimeout(timer.current); start.current = null; };
  const bind = (id: number) => ({
    onContextMenu: (e: MouseEvent) => { e.preventDefault(); stop(); setSpot({ id, x: e.clientX, y: e.clientY }); },
    onPointerDown: (e: PointerEvent) => {
      fired.current = false; if (e.pointerType === 'mouse') return;
      const x = e.clientX, y = e.clientY; start.current = [x, y]; clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { fired.current = true; start.current = null; setSpot({ id, x, y }); }, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => { const s = start.current; if (s && Math.hypot(e.clientX - s[0], e.clientY - s[1]) > SLIP) stop(); },
    onPointerUp: stop, onPointerCancel: stop,
    onClickCapture: (e: MouseEvent) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } },
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return { spot, close: () => setSpot(null), bind };
}

/** Маленькое меню у пальца или курсора. Закрывается по Esc, прокрутке и нажатию мимо. */
export function HoldMenu({ spot, close, items }: { spot: Spot; close: () => void; items: { label: string; run: () => void }[] }) {
  const ref = useRef<HTMLDivElement>(null), [pos, setPos] = useState({ left: spot.x, top: spot.y });
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, pad = 8;
    setPos({ left: Math.max(pad, Math.min(spot.x, innerWidth - w - pad)), top: Math.max(pad, spot.y + h + pad > innerHeight ? spot.y - h : spot.y) });
    el.querySelector('button')?.focus();
    const away = (e: Event) => { if (!el.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    // в тот же такт, что и открытие, нажатие мимо ещё не считается
    const t = setTimeout(() => { addEventListener('pointerdown', away, true); addEventListener('scroll', close, { passive: true }); });
    addEventListener('keydown', key, true);
    return () => { clearTimeout(t); removeEventListener('pointerdown', away, true); removeEventListener('scroll', close); removeEventListener('keydown', key, true); };
  }, [spot]);
  return <div ref={ref} class="hold" role="menu" aria-label={nm(spot.id)} style={{ left: `${pos.left}px`, top: `${pos.top}px` }}><b>{nm(spot.id)}</b>{items.map((it) => <button key={it.label} role="menuitem" onClick={() => { it.run(); close(); }}>{it.label}</button>)}</div>;
}
