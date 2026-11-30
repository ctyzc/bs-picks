// Режим приложения «Драфт» на Mac: кадры приходят от него, выбирать окно и нажимать ничего не надо.
const KEY = 'bs-draft-app';
const open = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
/** Страницу открыл «Драфт». Помним до закрытия вкладки, чтобы обновление страницы не сбивало чтение. */
export const AUTO = typeof location !== 'undefined' && (location.hash === '#draft' || open());
if (typeof location !== 'undefined' && location.hash === '#draft') {
  history.replaceState(null, '', location.href.split('#')[0]);
  try { sessionStorage.setItem(KEY, '1'); } catch { /* просто не запомним */ }
}
export const APP = 'http://127.0.0.1:47821/frame';
/** Просьба «Драфту» подать сигнал. */
export const PING = 'http://127.0.0.1:47821/ping';
/** ask — браузер, похоже, спрашивает разрешение; app — «Драфт» не отвечает; ipad — нет картинки. */
export type Link = 'ask' | 'app' | 'ipad' | 'ok';
/** Забирает кадры у «Драфта», пока не остановят. Обрывы переживает сам. */
export async function pull(alive: () => boolean, onFrame: (b: ImageBitmap) => void, onLink: (l: Link) => void, get: typeof fetch = (...a) => fetch(...a), wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))) {
  let seq = -1, once = false;
  while (alive()) {
    const slow = once ? 0 : setTimeout(() => { if (alive()) onLink('ask'); }, 1500);
    try {
      const r = await get(`${APP}?after=${seq}`, { cache: 'no-store', ...(once ? { signal: AbortSignal.timeout(6000) } : {}) });
      clearTimeout(slow); once = true; if (!alive()) return;
      if (r.status === 200) { const b = await createImageBitmap(await r.blob()); seq = +(r.headers.get('X-Seq') ?? -1); if (!alive()) return b.close(); onFrame(b); onLink('ok'); }
      else { seq = -1; onLink('ipad'); await wait(500); }
    } catch { clearTimeout(slow); if (!alive()) return; seq = -1; onLink('app'); await wait(1500); }
  }
}
