// Тонкий клиент API: один темп на весь процесс, паузы при 429, ключ не логируется.
const BASE = process.env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1';
const RPS = Number(process.env.BS_RPS ?? 4);
const gap = 1000 / RPS;

let nextSlot = 0;
export const counters = { ok: 0, notFound: 0, limited: 0, failed: 0, ms: 0 };
export class RateLimited extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function slot() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + gap;
  if (at > now) await sleep(at - now);
}

export const encTag = (tag: string) => '%23' + tag.replace(/^#/, '');
export let lastHeaders: Headers | null = null;

/** null = 404 или временная ошибка после повторов. Частые 429 останавливают весь прогон. */
export async function get<T>(path: string, retries = 2): Promise<T | null> {
  const key = process.env.BS_API_KEY;
  if (!key) throw new Error('Нет BS_API_KEY');
  for (let attempt = 0; ; attempt++) {
    await slot();
    const t = Date.now();
    let status = 0;
    try {
      const r = await fetch(BASE + path, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(15000),
      });
      status = r.status;
      lastHeaders = r.headers;
      counters.ms += Date.now() - t;
      if (r.ok) {
        counters.ok++;
        return (await r.json()) as T;
      }
      await r.body?.cancel();
    } catch {
      status = -1;
    }
    if (status === 404) return counters.notFound++, null;
    if (status === 403) throw new Error('403: ключ не принят (проверьте IP ключа)');
    if (status === 429) {
      if (++counters.limited > 5) throw new RateLimited('Слишком много 429, останавливаюсь');
      nextSlot = Date.now() + 20000;
    }
    if (attempt >= retries) return counters.failed++, null;
    await sleep(1500 * (attempt + 1));
  }
}
