// Поиск балансов в «Version History» вики. Только чтение; ошибка источника не мешает сбору.
export interface Patch { date: string; name: string; brawlers?: number[] }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const keyOf = (s: string) => s.toUpperCase().replace(/[’']/g, "'").replace(/[^A-Z0-9&.' -]/g, '').trim();

/** Имена бойцов, стоящие отдельной строкой или заголовком в разделе баланса. */
export function changedBrawlers(text: string, names: Map<string, number>): number[] {
  const out = new Set<number>();
  for (const line of text.split('\n')) {
    const t = keyOf(line.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<[^>]+>|\{\{[^}]*\}\}|^=+|=+\s*$|'''?/g, '').replace(/:\s*$/, ''));
    const id = names.get(t); if (id !== undefined) out.add(id);
  }
  return [...out].sort((a, b) => a - b);
}
/** Разделы второго уровня: «Maintenance - November 11», «Release Notes November 2026». */
export function parsePatches(wiki: string, year: number, today: string, names: Map<string, number>, seenOn: string): Patch[] {
  const out: Patch[] = [], heads = [...wiki.matchAll(/^==(?!=)\s*(.*?)\s*==\s*$/gm)];
  heads.forEach((h, i) => {
    const body = wiki.slice(h.index! + h[0].length, heads[i + 1]?.index ?? wiki.length), at = body.search(/balance changes/i);
    if (at < 0) return;
    const words = h[1].toLowerCase(), m = MONTHS.findIndex((x) => new RegExp(`\\b${x}`).test(words)), day = /\b(\d{1,2})(?:st|nd|rd|th)?\b(?!\d)/.exec(words.replace(/\b20\d\d\b/g, ''))?.[1];
    if (m < 0) return;
    // у больших обновлений в заголовке нет числа: берём день, когда раздел впервые увидели
    const date = day && +day >= 1 && +day <= 31 ? iso(year, m, +day) : seenOn;
    // без числа верим только свежему заголовку: этот месяц или прошлый в первые 10 дней. Иначе старое обновление стало бы «сегодняшним»
    if (!day) { const t = new Date(today), back = (t.getUTCFullYear() - year) * 12 + t.getUTCMonth() - m; if (!(back === 0 || (back === 1 && t.getUTCDate() <= 10))) return; }
    const limit = new Date(Date.parse(today) - 60 * 864e5).toISOString().slice(0, 10);
    if (Number.isNaN(Date.parse(date)) || date > today || date < limit) return;
    out.push({ date, name: h[1], brawlers: changedBrawlers(body.slice(at), names) });
  });
  return out;
}
/** Новое добавляем к известному. Большое обновление без числа узнаём по названию, чтобы дата не ползла. */
export function mergePatches(known: Patch[], found: Patch[], seed: Patch[]): Patch[] {
  const out = known.map((p) => ({ ...p }));
  for (const f of found) {
    const same = out.find((p) => p.name === f.name);
    if (same) { same.brawlers = [...new Set([...(same.brawlers ?? []), ...(f.brawlers ?? [])])].sort((a, b) => a - b); continue; }
    const s = seed.find((p) => p.date === f.date) ?? (/^release notes/i.test(f.name) ? seed.find((p) => p.date.slice(0, 7) === f.date.slice(0, 7) && Math.abs(Date.parse(p.date) - Date.parse(f.date)) < 40 * 864e5) : undefined);
    out.push(s ? { ...f, date: s.date } : f);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(-20);
}
/** Один патч на дату: имя из своего списка, состав изменений из вики. */
export function uniqueByDate(list: Patch[]): Patch[] {
  const m = new Map<string, Patch>();
  for (const p of list) { const o = m.get(p.date); m.set(p.date, o ? { ...o, ...(o.brawlers ? {} : p.brawlers ? { brawlers: p.brawlers } : {}) } : p); }
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}
