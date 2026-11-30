// Перенос данных сайта между браузерами одним файлом. На сервер он не уходит.
export const KEYS = ['bs-acc', 'bs-key', 'bs-hist', 'bs-results', 'bs-marks', 'bs-scan', 'bs-trial', 'bs-lang', 'bs-auto'] as const;
const MAX = 8_000_000;
export function exportData(get: (k: string) => string | null): string {
  const data: Record<string, string> = {}; for (const k of KEYS) { const v = get(k); if (v !== null) data[k] = v; }
  return JSON.stringify({ app: 'bs-picks', v: 1, data });
}
/** Только известные ключи с разбираемым содержимым; null — файл не наш. */
export function importData(text: string): Partial<Record<(typeof KEYS)[number], string>> | null {
  if (text.length > MAX) return null;
  try {
    const x = JSON.parse(text) as { app?: unknown; v?: unknown; data?: Record<string, unknown> };
    if (x?.app !== 'bs-picks' || x.v !== 1 || !x.data || typeof x.data !== 'object') return null;
    const out: Partial<Record<(typeof KEYS)[number], string>> = {};
    for (const k of KEYS) { const v = x.data[k]; if (typeof v !== 'string') continue; const p: unknown = JSON.parse(v); if (shape(k, p)) out[k] = v; }
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}
const obj = (p: unknown): p is Record<string, unknown> => !!p && typeof p === 'object' && !Array.isArray(p);
function shape(k: (typeof KEYS)[number], p: unknown): boolean {
  switch (k) {
    case 'bs-acc': return obj(p) && Array.isArray(p.mates) && (p.mine === null || (obj(p.mine) && typeof p.mine.tag === 'string' && Array.isArray(p.mine.brawlers)));
    case 'bs-hist': return obj(p) && Array.isArray(p.battles);
    case 'bs-key': return typeof p === 'string' && /^[0-9a-f]{32}$/.test(p);
    case 'bs-marks': return obj(p);
    case 'bs-lang': return p === 'ru' || p === 'en';
    case 'bs-auto': return typeof p === 'boolean';
    default: return Array.isArray(p);
  }
}
