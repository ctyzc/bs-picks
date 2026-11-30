// Рост и падение за неделю. Показываем только то, что не объясняется случайностью.
export interface TrendRow { day: string; map: number; a: number[]; b: number[]; aWon: boolean }
export interface Trends { all: number[]; map: number[][]; from: string | null }
const DAY = 864e5;
function delta(w1: number, n1: number, w0: number, n0: number, minN: number, zMin: number): number {
  if (n1 < minN || n0 < minN) return 0;
  const p1 = w1 / n1, p0 = w0 / n0, p = (w1 + w0) / (n1 + n0), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n0));
  const d = p1 - p0;
  return se > 0 && Math.abs(d / se) >= zMin && Math.abs(d) >= 0.015 ? +(d * 100).toFixed(1) : 0;
}
/** Последние 7 дней против предыдущих 7. Пороги учитывают, что сравнений сотни (бойцы) и тысячи (бойцы × карты). */
export function trends(rows: Iterable<TrendRow>, n: number, maps: number, now: number): Trends {
  const mk = () => [new Float64Array(n * (maps + 1)), new Float64Array(n * (maps + 1))];
  const [w1, c1] = mk(), [w0, c0] = mk();
  for (const r of rows) {
    const age = (now - Date.parse(r.day)) / DAY; if (age >= 15) continue;
    const [w, c] = age < 8 ? [w1, c1] : [w0, c0];
    for (const [t, won] of [[r.a, r.aWon], [r.b, !r.aWon]] as const) for (const i of t) { c[i]++; c[(r.map + 1) * n + i]++; if (won) { w[i]++; w[(r.map + 1) * n + i]++; } }
  }
  const at = (k: number, minN: number, z: number) => delta(w1[k], c1[k], w0[k], c0[k], minN, z);
  const all = Array.from({ length: n }, (_, i) => at(i, 300, 3.2));
  return { all, map: Array.from({ length: maps }, (_, m) => Array.from({ length: n }, (_, i) => at((m + 1) * n + i, 100, 4))), from: c0.some((x) => x >= 300) ? new Date(now - 14 * DAY).toISOString().slice(0, 10) : null };
}
