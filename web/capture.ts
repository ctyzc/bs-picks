// Чтение экрана: захват окна, часы, выученные эталоны. Живёт вне страниц, чтобы переход в «Мету» его не обрывал.
import font from '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2?url';
import { useEffect, useState } from 'preact/hooks';
import type { Seen, Unsure } from '../engine/scan-session.ts';
import { type Kind, type Learned, NAME, nameScore, type Patch } from '../engine/scan.ts';
import { AUTO, pull, type Link } from './auto.ts';
import { store } from './state.ts';

export interface WatchState { on: 'off' | 'loading' | 'on'; error: 'fail' | 'denied' | null; seen: Seen | null; unsure: Unsure[]; map: number | null; mapUnsure: boolean; ms: number; miss: number; learned: number; link: Link }
const b64 = (d: Float32Array) => { let s = ''; for (const v of d) s += String.fromCharCode(v < 0 ? 255 : Math.min(254, Math.round(v))); return btoa(s); };
const un64 = (t: string) => Float32Array.from(atob(t), (c) => (c.charCodeAt(0) === 255 ? -1 : c.charCodeAt(0)));
interface Saved { k: Kind | 'map'; id: number; w: number; h: number; d: string }
const KEY = 'bs-scan', CAP = 150;
const saved = () => store.get<Saved[]>(KEY, []);
const toPatch = (s: Saved): Patch => ({ w: s.w, h: s.h, d: un64(s.d) });
const faces = (): Learned[] => saved().filter((s) => s.k !== 'map').map((s) => ({ kind: s.k as Kind, id: s.id, p: toPatch(s) }));
function remember(k: Kind | 'map', id: number, p: Patch) { store.set(KEY, [...saved().filter((s) => !(s.k === 'map' && k === 'map' && s.id === id)), { k, id, w: p.w, h: p.h, d: b64(p.d) }].slice(-CAP)); set({ learned: saved().length }); }

export const canWatch = () => AUTO || typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia && matchMedia('(pointer: fine)').matches;
let state: WatchState = { on: 'off', error: null, seen: null, unsure: [], map: null, mapUnsure: false, ms: 0, miss: 0, learned: 0, link: 'app' };
const subs = new Set<(s: WatchState) => void>();
const set = (p: Partial<WatchState>) => { state = { ...state, ...p }; for (const f of subs) f(state); };
export function useWatch() { const [s, go] = useState(state); useEffect(() => { subs.add(go); go(state); return () => { subs.delete(go); }; }, []); return s; }

let bmp: ImageBitmap | null = null, worker: Worker | null = null, stream: MediaStream | null = null, video: HTMLVideoElement | null = null, busy = false, name: Patch | null = null, names: { id: number; m: Patch[] }[] = [], nameKey = 0, checked = 0;
/** Что уже отдано драфту: сравнение идёт с этим, а не с прошлым кадром, поэтому ничего не теряется. */
export const given: { seen: Seen | null; map: number; picked: number } = { seen: null, map: 0, picked: 0 };
export function stop() { worker?.terminate(); worker = null; for (const t of stream?.getTracks() ?? []) t.stop(); stream = null; video = null; bmp?.close(); bmp = null; busy = false; name = null; given.seen = null; given.map = 0; nameKey = checked = 0; set({ on: 'off', seen: null, unsure: [], map: null, mapUnsure: false }); }
export async function start(ids: number[], maps: { id: number; name: string }[]) {
  if (state.on !== 'off') return;
  set({ on: 'loading', error: null, learned: saved().length });
  if (!AUTO) try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false }); } catch { return set({ on: 'off', error: 'denied' }); }
  const mine = stream;
  if (stream) {
    stream.getVideoTracks()[0].onended = () => { if (stream === mine) stop(); };
    video = Object.assign(document.createElement('video'), { muted: true, srcObject: stream }); video.playsInline = true;
  }
  try { await video?.play(); names = await render(maps); } catch { if (stream === mine) { stop(); set({ error: 'fail' }); } return; }
  if ((state as WatchState).on !== 'loading') return; // пока грузился шрифт, чтение могли остановить
  if (stream !== mine) return;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true })!;
  worker = new Worker(new URL('./scan-worker.ts', import.meta.url), { type: 'module' });
  worker.onerror = () => { stop(); set({ error: 'fail' }); };
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.t === 'fail') { stop(); set({ error: 'fail' }); }
    else if (m.t === 'ready') set({ on: 'on', miss: m.miss });
    else if (m.t === 'tick') {
      const src = bmp ?? video, sw = bmp ? bmp.width : video?.videoWidth, sh = bmp ? bmp.height : video?.videoHeight;
      if (busy || !src || !sw || !sh) return;
      const k = Math.min(1, 1500 / sw), w = Math.round(sw * k), h = Math.round(sh * k);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      cx.drawImage(src, 0, 0, w, h); const d = cx.getImageData(0, 0, w, h); busy = true;
      worker?.postMessage({ t: 'frame', f: { width: w, height: h, data: d.data } }, [d.data.buffer]);
    } else if (m.t === 'seen') {
      busy = false; const seen: Seen = m.seen; if (m.name) name = m.name;
      const p: Partial<WatchState> = { seen, unsure: m.unsure, ms: m.ms };
      if (seen.epoch !== nameKey) { nameKey = seen.epoch; checked = 0; p.map = null; p.mapUnsure = false; }
      // название сверяем, пока не узнали, но не на каждом кадре
      if (m.name && state.map === null && seen.first && checked++ % 18 === 0) { const id = readName(m.name); p.map = id; p.mapUnsure = id === null; }
      set(p);
    }
  };
  worker.postMessage({ t: 'init', ids, learned: faces() });
  const w0 = worker;
  // пропала картинка: старый кадр не держим, иначе сайт читал бы его снова и снова
  if (AUTO) void pull(() => worker === w0, (b) => { bmp?.close(); bmp = b; }, (l) => { if (l !== 'ok') { bmp?.close(); bmp = null; } if (state.link !== l) set({ link: l }); });
}
export function answer(u: Unsure, id: number) { const l: Learned = { kind: u.kind, id, p: u.p }; remember(u.kind, id, u.p); worker?.postMessage({ t: 'answer', kind: u.kind, i: u.i, id, l }); set({ unsure: state.unsure.filter((x) => x.kind !== u.kind || x.i !== u.i) }); }
/** Карту назвал пользователь: в следующий раз узнаем её по надписи. */
export function answerMap(id: number) { if (state.on !== 'on' || state.map === id || !name || !state.mapUnsure) return; remember('map', id, name); set({ map: id, mapUnsure: false }); }
export function forget() { store.set(KEY, []); worker?.postMessage({ t: 'forget' }); set({ learned: 0 }); }

/** Названия карт тем же шрифтом, что в игре, в нескольких размерах. */
async function render(maps: { id: number; name: string }[]) {
  const f = new FontFace('Lilita Scan', `url(${font})`); await f.load(); document.fonts.add(f);
  const w = NAME[2] / 2, h = NAME[3] / 2, c = document.createElement('canvas'); c.width = w * 4; c.height = h * 4; const x = c.getContext('2d', { willReadFrequently: true })!;
  return maps.map(({ id, name }) => ({ id, m: SIZES.map((px) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = `${px * 2}px "Lilita Scan"`; x.textBaseline = 'alphabetic'; x.fillText(name, 7 * 2, 25 * 2);
    const d = x.getImageData(0, 0, c.width, c.height).data, m = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += d[((j * 4 + b) * c.width + i * 4 + a) * 4]; m[j * w + i] = s / 16; }
    return { w, h, d: m };
  }) }));
}
const SIZES = [17, 18, 19, 20, 21, 22, 23];
/** Белое поверх цветной плашки: вычитаем фон, остаются буквы. */
const ink = (p: Patch): Patch => ({ ...p, d: p.d.map((v) => Math.max(0, v - 130) * 2.04) });
export function nameHits(p: Patch) { const a = ink(p); return names.map(({ id, m }) => ({ id, s: Math.max(...m.map((b) => nameScore(a, b, 4, 4))) })).sort((x, y) => y.s - x.s); }
function readName(p: Patch): number | null {
  for (const s of saved()) if (s.k === 'map' && nameScore(ink(p), ink(toPatch(s)), 2, 2) > 0.9) return s.id;
  const [a, b] = nameHits(p); return a && a.s >= 0.78 && a.s - (b?.s ?? 0) >= 0.1 ? a.id : null;
}
