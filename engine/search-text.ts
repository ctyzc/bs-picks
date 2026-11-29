// Поиск по имени: русский, английский, прозвища, опечатки, чужая раскладка.
const EN = "`qwertyuiop[]asdfghjkl;'zxcvbnm,.", RU = 'ёйцукенгшщзхъфывапролджэячсмитьбю';
const swap = (s: string) => [...s].map((c) => { const i = EN.indexOf(c), j = RU.indexOf(c); return i >= 0 ? RU[i] : j >= 0 ? EN[j] : c; }).join('');
export const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/э/g, 'е').replace(/[^a-zа-я0-9]/g, '');
const normKeep = (s: string) => s.toLowerCase().trim();

function dist(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) {
      const k = a[i - 1] === b[j - 1] ? 0 : 1;
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + k);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
    }
    p2 = p; p = c;
  }
  return p[b.length];
}
export interface Entry<T> { key: T; words: string[] }
export const entry = <T>(key: T, ...names: (string | undefined)[]): Entry<T> => ({
  key, words: [...new Set(names.filter(Boolean).flatMap((n) => n!.split(',')).flatMap((n) => [norm(n), ...n.split(/[\s\-&]+/).map(norm)]).filter((w) => w.length > 0))],
});
export interface Hit<T> { key: T; score: number }
/** Чем меньше score, тем лучше: 0 — точное, 1 — начало, 2 — внутри, 3+ — опечатка. */
export function find<T>(list: Entry<T>[], query: string, limit = 8): Hit<T>[] {
  const raw = normKeep(query), variants = [norm(raw), norm(swap(raw))].filter((v, i, a) => v && a.indexOf(v) === i);
  const out: Hit<T>[] = [];
  for (const e of list) {
    let best = 99;
    variants.forEach((q, vi) => {
      for (const w of e.words) {
        let s = 99;
        if (w === q) s = 0;
        else if (w.startsWith(q)) s = 1 + (w.length - q.length) * 0.01;
        else if (q.length >= 2 && w.includes(q)) s = 2 + w.indexOf(q) * 0.01;
        else if (q.length >= 3) {
          const max = q.length >= 6 ? 2 : 1;
          const d = Math.min(dist(q, w, max), w.length > q.length ? dist(q, w.slice(0, q.length), max) + 0.3 : 99);
          if (d <= max + 0.3) s = 3 + d;
        }
        best = Math.min(best, s + vi * 0.05);
      }
    });
    if (best < 99) out.push({ key: e.key, score: best });
  }
  out.sort((a, b) => a.score - b.score);
  // если есть нормальные совпадения, опечатки не показываем
  const strong = out.filter((h) => h.score < 3);
  return (strong.length ? strong : out).slice(0, limit);
}
