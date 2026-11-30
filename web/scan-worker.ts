// Разбор кадров вне страницы. Кадры никуда не отправляются и не сохраняются.
import { type Img, type Learned, Matcher, type Frame, type Kind } from '../engine/scan.ts';
import { Session } from '../engine/scan-session.ts';
import { img } from './scan-img.ts';

export type ToScan = { t: 'init'; ids: number[]; learned: Learned[] } | { t: 'frame'; f: Frame } | { t: 'answer'; kind: Kind; i: number; id: number; l: Learned | null } | { t: 'forget' };
let s: Session | null = null;
async function load(id: number, kind: 'borderless' | 'emoji'): Promise<Img | null> {
  try {
    const r = await fetch(img(id, kind)); if (!r.ok) return null;
    const b = await createImageBitmap(await r.blob()), c = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true })!; c.drawImage(b, 0, 0);
    return { id, width: b.width, height: b.height, data: c.getImageData(0, 0, b.width, b.height).data };
  } catch { return null; }
}
onmessage = async (e: MessageEvent<ToScan>) => {
  const m = e.data;
  if (m.t === 'init') {
    const get = async (k: 'borderless' | 'emoji') => { const out: Img[] = []; for (let i = 0; i < m.ids.length; i += 12) out.push(...(await Promise.all(m.ids.slice(i, i + 12).map((id) => load(id, k)))).filter((x): x is Img => !!x)); return out; };
    const [a, b] = await Promise.all([get('borderless'), get('emoji')]);
    // без части портретов на месте отсутствующего уверенно встал бы похожий
    const miss = 2 * m.ids.length - a.length - b.length;
    if (a.length < m.ids.length * 0.9 || b.length < m.ids.length * 0.9) return postMessage({ t: 'fail' });
    s = new Session(new Matcher(a, b, m.learned)); s.matcher.warm(); postMessage({ t: 'ready', miss });
    // часы в воркере: таймер страницы браузер тормозит, когда вкладка не на виду
    setInterval(() => postMessage({ t: 'tick' }), 100);
  } else if (!s) return;
  else if (m.t === 'frame') { const t = performance.now(), seen = s.feed(m.f); postMessage({ t: 'seen', seen, unsure: s.unsure(), name: seen.live ? s.name : null, ms: performance.now() - t }); }
  else if (m.t === 'answer') { if (m.l) s.matcher.learned.push(m.l); s.answer(m.kind, m.i, m.id); s.forget(); }
  else if (m.t === 'forget') { s.matcher.learned = []; s.forget(); }
};
