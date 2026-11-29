import { describe, expect, it } from 'vitest';
import { fit, logit, score, PRIORS, type Sample } from '../model/fit.ts';

let s = 42;
const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const N = 14, sig = (x: number) => 1 / (1 + Math.exp(-x));
const str = (i: number) => (i - 6.5) * 0.06;
function make(count: number): Sample[] {
  return Array.from({ length: count }, () => {
    const p = Array.from({ length: N }, (_, i) => [rnd(), i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]).slice(0, 6);
    const a = p.slice(0, 3), b = p.slice(3);
    let z = a.reduce((q, i) => q + str(i), 0) - b.reduce((q, i) => q + str(i), 0);
    // заложено: 0 контрит 13, 5 и 6 — хорошая связка
    if (a.includes(0) && b.includes(13)) z += 0.5; if (b.includes(0) && a.includes(13)) z -= 0.5;
    if (a.includes(5) && a.includes(6)) z += 0.35; if (b.includes(5) && b.includes(6)) z -= 0.35;
    return { map: 0, mode: 0, a, b, y: rnd() < sig(z) ? 1 : 0, w: 1 };
  });
}
const d = { n: N, modes: 1, maps: 1 };
const data = make(40000), f = fit(data, d, { ...PRIORS, sG: 0.2, mG: 0.2 });

describe('модель', () => {
  it('находит заложенный контрпик, и он не путается с силой', () => {
    // движок использует сумму общей и режимной части, её и проверяем
    const at = (k: number) => f.mG[k] + f.mM[k];
    const m = (i: number, j: number) => (i < j ? at(i * N + j) : -at(j * N + i));
    const all = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j) all.push([i, j, m(i, j)]);
    all.sort((x, y) => y[2] - x[2]);
    expect(all[0].slice(0, 2)).toEqual([0, 13]);
    expect(all[0][2]).toBeGreaterThan(0.2);
  });
  it('находит заложенную связку', () => {
    let best = [0, 0, -9]; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (f.sG[i * N + j] > best[2]) best = [i, j, f.sG[i * N + j]];
    expect(best.slice(0, 2)).toEqual([5, 6]);
  });
  it('симметрия: P(A против B) = 1 − P(B против A)', () => {
    for (const x of data.slice(0, 200)) expect(logit(f, x) + logit(f, { ...x, a: x.b, b: x.a })).toBeCloseTo(0, 6);
  });
  it('на новых боях лучше монетки и лучше модели без пар', () => {
    const te = make(40000), full = score(f, te), base = score(fit(data, d, PRIORS, { pairs: false }), te, false);
    expect(full.logloss).toBeLessThan(0.6931); expect(full.logloss).toBeLessThan(base.logloss);
  });
  it('на чистом шуме не выдумывает контрпики', () => {
    const noise = make(20000).map((x) => ({ ...x, y: rnd() < 0.5 ? 1 : 0 })), g = fit(noise, d, PRIORS);
    expect(Math.max(...g.mG.map(Math.abs))).toBeLessThan(0.12);
  });
});
