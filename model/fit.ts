// Модель исхода драфта: сила бойца (общая + режим + карта) + связки + матчапы. Обучение: MAP-оценка (логистическая регрессия с априорными разбросами).
export interface Sample { map: number; mode: number; a: number[]; b: number[]; y: number; w: number }
export interface Dims { n: number; modes: number; maps: number }
/** Априорные разбросы: чем меньше, тем сильнее оценка тянется к более общему уровню. */
export interface Priors { g: number; m: number; p: number; sG: number; sM: number; mG: number; mM: number }
export const PRIORS: Priors = { g: 0.25, m: 0.12, p: 0.12, sG: 0.05, sM: 0.03, mG: 0.09, mM: 0.05 };

export interface Fit { d: Dims; g: Float32Array; m: Float32Array; p: Float32Array; sG: Float32Array; sM: Float32Array; mG: Float32Array; mM: Float32Array }
const sig = (x: number) => 1 / (1 + Math.exp(-x));

export function logit(f: Fit, s: { map: number; mode: number; a: number[]; b: number[] }, pairs = true): number {
  const { n } = f.d, M = s.mode * n, P = s.map * n, NN = n * n, MM = s.mode * NN;
  let z = 0;
  for (const i of s.a) z += f.g[i] + f.m[M + i] + f.p[P + i];
  for (const i of s.b) z -= f.g[i] + f.m[M + i] + f.p[P + i];
  if (!pairs) return z;
  const syn = (t: number[]) => { let v = 0; for (let x = 0; x < t.length; x++) for (let y = x + 1; y < t.length; y++) { const k = Math.min(t[x], t[y]) * n + Math.max(t[x], t[y]); v += f.sG[k] + f.sM[MM + k]; } return v; };
  z += syn(s.a) - syn(s.b);
  for (const i of s.a) for (const j of s.b) { if (i === j) continue; const k = i < j ? i * n + j : j * n + i, sg = i < j ? 1 : -1; z += sg * (f.mG[k] + f.mM[MM + k]); }
  return z;
}

/** Выпуклая задача: ускоренный градиентный спуск с диагональным предобуславливателем и перезапуском. Детерминирован. */
export function fit(data: Sample[], d: Dims, pr: Priors, opt: { pairs?: boolean; iters?: number } = {}): Fit {
  const pairs = opt.pairs ?? true, iters = opt.iters ?? 80;
  const { n } = d, NN = n * n;
  const sizes = [n, d.modes * n, d.maps * n, NN, d.modes * NN, NN, d.modes * NN];
  const off: number[] = []; let tot = 0;
  for (const s of sizes) { off.push(tot); tot += s; }
  const lamG = [pr.g, pr.m, pr.p, pr.sG, pr.sM, pr.mG, pr.mM].map((s) => 1 / (s * s));
  const K = 18 + (pairs ? 30 : 0);
  // признаки один раз разворачиваем в плоский массив: индекс со знаком
  const F = new Int32Array(data.length * K);
  data.forEach((s, q) => {
    let c = q * K; const end = c + K, M = s.mode * n, P = s.map * n, MM = s.mode * NN;
    const put = (g: number, i: number, v: number) => { F[c++] = v * (off[g] + i + 1); };
    for (let t = 0; t < 2; t++) for (const i of t ? s.b : s.a) { const v = t ? -1 : 1; put(0, i, v); put(1, M + i, v); put(2, P + i, v); }
    if (pairs) {
      for (let t = 0; t < 2; t++) { const u = t ? s.b : s.a, v = t ? -1 : 1; for (let x = 0; x < 3; x++) for (let y = x + 1; y < 3; y++) { const k = Math.min(u[x], u[y]) * n + Math.max(u[x], u[y]); put(3, k, v); put(4, MM + k, v); } }
      for (const i of s.a) for (const j of s.b) { if (i === j) continue; const k = i < j ? i * n + j : j * n + i, v = i < j ? 1 : -1; put(5, k, v); put(6, MM + k, v); }
    }
    while (c < end) F[c++] = 0;
  });
  const lam = new Float32Array(tot);
  for (let g = 0; g < 7; g++) lam.fill(lamG[g], off[g], off[g] + sizes[g]);
  const H = new Float32Array(tot);
  for (let q = 0; q < data.length; q++) for (let c = q * K; c < (q + 1) * K; c++) if (F[c]) H[Math.abs(F[c]) - 1] += 0.25 * data[q].w;
  let th = new Float32Array(tot), v = new Float32Array(tot), damp = 6, t = 1, prev = Infinity;
  const G = new Float32Array(tot), next = new Float32Array(tot);
  for (let it = 0; it < iters; it++) {
    G.fill(0);
    let obj = 0;
    for (let q = 0; q < data.length; q++) {
      const s = data[q], a = q * K, e = a + K;
      let z = 0;
      for (let c = a; c < e; c++) { const f = F[c]; if (f > 0) z += v[f - 1]; else if (f < 0) z -= v[-f - 1]; }
      const m = s.y ? z : -z;
      obj += s.w * (m > 0 ? Math.log1p(Math.exp(-m)) : -m + Math.log1p(Math.exp(m)));
      const r = (sig(z) - s.y) * s.w;
      for (let c = a; c < e; c++) { const f = F[c]; if (f > 0) G[f - 1] += r; else if (f < 0) G[-f - 1] -= r; }
    }
    for (let i = 0; i < tot; i++) if (v[i]) obj += 0.5 * lam[i] * v[i] * v[i];
    if (obj > prev + 1e-6 * Math.abs(prev)) { v.set(th); t = 1; damp *= 1.6; prev = Infinity; continue; } // перелёт: откат и шаг меньше
    prev = obj;
    for (let i = 0; i < tot; i++) if (H[i]) next[i] = v[i] - (G[i] + lam[i] * v[i]) / (damp * H[i] + lam[i]);
    const t2 = (1 + Math.sqrt(1 + 4 * t * t)) / 2, mom = (t - 1) / t2;
    for (let i = 0; i < tot; i++) if (H[i]) { v[i] = next[i] + mom * (next[i] - th[i]); th[i] = next[i]; }
    t = t2;
  }
  const part = (k: number) => th.slice(off[k], off[k] + sizes[k]);
  return { d, g: part(0), m: part(1), p: part(2), sG: part(3), sM: part(4), mG: part(5), mM: part(6) };
}

export function score(f: Fit, data: Sample[], pairs = true) {
  let ll = 0, hit = 0, w = 0;
  const bins = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (const s of data) {
    const p = Math.min(0.999, Math.max(0.001, sig(logit(f, s, pairs))));
    ll -= s.y ? Math.log(p) : Math.log(1 - p);
    if (p > 0.5 === s.y > 0.5) hit++;
    w++;
    const c = p > 0.5 ? [p, s.y] : [1 - p, 1 - s.y], b = Math.min(9, Math.floor((c[0] - 0.5) * 20));
    bins[b][0]++; bins[b][1] += c[0]; bins[b][2] += c[1];
  }
  return { logloss: ll / w, acc: hit / w, n: w, calib: bins.filter((b) => b[0] >= 30).map((b) => ({ n: b[0], said: +(b[1] / b[0]).toFixed(3), was: +(b[2] / b[0]).toFixed(3) })) };
}

/** Множитель уверенности: подбираем на отдельной выборке, чтобы «72%» и правда значило 72%. */
export function temperature(f: Fit, data: Sample[], pairs = true): number {
  const z = data.map((s) => logit(f, s, pairs)); let best = 1, bl = Infinity;
  for (let t = 0.5; t <= 1.2; t += 0.02) { let l = 0; data.forEach((s, i) => { const m = (s.y ? z[i] : -z[i]) * t; l += Math.log1p(Math.exp(-m)); }); if (l < bl) { bl = l; best = t; } }
  return +best.toFixed(2);
}
export function rescale(f: Fit, t: number): Fit { const k = (a: Float32Array) => a.map((x) => x * t); return { ...f, g: k(f.g), m: k(f.m), p: k(f.p), sG: k(f.sG), sM: k(f.sM), mG: k(f.mG), mM: k(f.mM) }; }

/** Насколько бойца берут на карте чаще (+) или реже (−), чем в целом: log-отношение долей, в пределах ±2. Исходов боёв не использует. */
export function familiarity(data: Sample[], d: Dims): Float32Array {
  const c = new Float64Array(d.maps * d.n), t = new Float64Array(d.maps), g = new Float64Array(d.n);
  for (const s of data) for (const i of [...s.a, ...s.b]) { c[s.map * d.n + i]++; t[s.map]++; g[i]++; }
  const G = g.reduce((a, b) => a + b, 0);
  return Float32Array.from(c, (x, k) => { const m = Math.floor(k / d.n), p = (g[k % d.n] + 1) / (G + d.n); return Math.max(-2, Math.min(2, Math.log((x + 200 * p) / ((t[m] + 200) * p)))); });
}
/** Вес этого сигнала: одномерная подгонка на отдельной выборке. 0, если он не помогает. */
export function fitFamiliarity(f: Fit, fam: Float32Array, data: Sample[], pairs = true) {
  const n = f.d.n, z = data.map((s) => logit(f, s, pairs)), x = data.map((s) => s.a.reduce((q, i) => q + fam[s.map * n + i], 0) - s.b.reduce((q, i) => q + fam[s.map * n + i], 0));
  const ll = (b: number) => data.reduce((l, s, i) => { const m = (s.y ? 1 : -1) * (z[i] + b * x[i]); return l + Math.log1p(Math.exp(-m)); }, 0) / data.length;
  let best = 0, bl = ll(0);
  for (let b = -0.1; b <= 0.2; b += 0.005) { const l = ll(b); if (l < bl - 2e-5) { bl = l; best = b; } }
  return { b: Math.max(0, +best.toFixed(3)), before: ll(0), after: bl };
}
export function addFamiliarity(f: Fit, fam: Float32Array, b: number): Fit { return { ...f, p: f.p.map((v, i) => v + b * fam[i]) }; }
