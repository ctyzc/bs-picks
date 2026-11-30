// Чтение вики: страницы, русские имена карт и бойцов. Всё необязательное: сбой возвращает пусто.
const EN = 'https://brawlstars.fandom.com/api.php', RU = 'https://brawlstars.fandom.com/ru/api.php';
export async function api(host: 'en' | 'ru', q: Record<string, string>): Promise<any> {
  const u = (host === 'en' ? EN : RU) + '?' + new URLSearchParams({ ...q, action: 'query', format: 'json', formatversion: '2' });
  try { const r = await fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'bs-picks' } }); return r.ok ? await r.json() : null; } catch { return null; }
}
export async function page(host: 'en' | 'ru', title: string): Promise<string | null> {
  const j = await api(host, { prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: title });
  return j?.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content ?? null;
}
/** «'''Вжух-вжух''' (англ. ''Double Swoosh'')» или картинка «Double Swoosh-Map.png» в начале страницы. */
export function mapNameRu(title: string, text: string, en: string): string | null {
  const head = text.slice(0, 1800), e = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`англ\\.\\s*'*${e}'*\\s*\\)`, 'i').test(head) || new RegExp(`=\\s*${e}-Map\\.png`, 'i').test(head) ? title.replace(/\s*\([^)]*\)$/, '') : null;
}
export async function findMapRu(en: string): Promise<string | null> {
  const j = await api('ru', { list: 'search', srsearch: `"${en}"`, srlimit: '5' });
  for (const h of j?.query?.search ?? []) { const t = await page('ru', h.title), n = t && mapNameRu(h.title, t, en); if (n && /[а-яё]/i.test(n)) return n; }
  return null;
}
export async function findBrawlerRu(en: string): Promise<string | null> {
  const j = await api('en', { prop: 'langlinks', lllang: 'ru', redirects: '1', titles: en });
  const n = j?.query?.pages?.[0]?.langlinks?.[0]?.title; return n && /[а-яё]/i.test(n) ? n : null;
}
/** Заголовки «Гаджет: …», «Звёздная сила: …», «Гиперзаряд: …» со страницы бойца, в порядке игры. */
export function abilitiesRu(text: string): { sp: string[]; g: string[]; hc: string[] } {
  const heads = [...text.matchAll(/^=+(.*?)=+\s*$/gm)].map((m) => m[1].replace(/\[\[.*?\]\]|\{\{.*?\}\}|'''?|<[^>]+>/g, '').trim());
  const get = (re: RegExp) => [...new Set(heads.filter((h) => re.test(h)).map((h) => h.split(':').slice(1).join(':').trim()))];
  return { sp: get(/^Зв[её]здная сила\s*:/i).slice(0, 2), g: get(/^Гаджет\s*:/i).slice(0, 2), hc: get(/^Гиперзаряд\s*:/i).slice(0, 1) };
}
