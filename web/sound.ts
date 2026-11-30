// Сигнал «твой ход». Firefox не даёт странице звучать без нажатия, поэтому сначала просим «Драфт», а без него звучим сами.
import { useEffect, useState } from 'preact/hooks';
import type { Cue } from '../engine/turn.ts';
import { AUTO, PING } from './auto.ts';
import { store } from './state.ts';
const subs = new Set<() => void>();
const flag = (key: string, d: boolean) => {
  let v: boolean | null = null;
  const get = () => (v ??= store.get(key, d)), set = (x: boolean) => { v = x; store.set(key, x); for (const f of subs) f(); };
  return { get, set, use: () => { const [, go] = useState(0); useEffect(() => { const f = () => go((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); return get(); } };
};
export const sound = flag('bs-sound', true);
export const big = flag('bs-big', AUTO);
let ctx: AudioContext | null = null;
async function tone(k: Cue) {
  try {
    // запрещённый звук resume() не отклоняет, а ждёт: поздний сигнал хуже никакого
    const c = (ctx ??= new AudioContext()); if (c.state !== 'running') await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 300))]); if ((c.state as string) !== 'running') return;
    (k === 'pick' ? [660, 880, 1100] : [520, 660]).forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.16; o.frequency.value = f; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.16); });
  } catch { /* без звука тоже работает */ }
}
/** Нажатие на странице разрешает ей звучать, пока вкладка открыта. */
export function unlock() { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* нет звука */ } }
export async function ping(k: Cue) {
  if (!sound.get()) return;
  if (AUTO) try { if ((await fetch(`${PING}?k=${k}`, { cache: 'no-store', signal: AbortSignal.timeout(2000) })).status === 204) return; } catch { /* старый «Драфт» или его нет */ }
  await tone(k);
}
