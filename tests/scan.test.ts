import { describe, expect, it } from 'vitest';
import { confident, locate, Matcher, patch, spec, view, type Frame, type Img, type Kind, type Place } from '../engine/scan.ts';
import { Session, type Seen } from '../engine/scan-session.ts';
import { applySeen, empty, reduce } from '../web/state.ts';

// искусственный экран: настоящие записи с никами в репозиторий не кладём
const art = (id: number): Img => { const n = 60, data = new Uint8ClampedArray(n * n * 4); let s = id * 7919 + 13; const c: number[][] = []; for (let i = 0; i < 36; i++) c.push([0, 1, 2].map(() => ((s = (s * 1103515245 + 12345) & 0x7fffffff) >> 8) & 255)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = c[((y / 10) | 0) * 6 + ((x / 10) | 0)]; data.set([...k, 255], (y * n + x) * 4); } return { id, width: n, height: n, data }; };
const ART = Array.from({ length: 30 }, (_, i) => art(i));
interface Scene { us?: (number | null)[]; them?: (number | null)[]; bu?: (number | null)[]; bt?: (number | null)[]; coin?: boolean; chat?: boolean[]; keyboard?: boolean; off?: boolean }
function screen(s: Scene, k = 1, dx = 0, dy = 0, pad = 0): Frame {
  const width = Math.round(1500 * k) + dx + pad, height = Math.round(1047 * k) + dy + pad, data = new Uint8ClampedArray(width * height * 4);
  const box = (x: number, y: number, w: number, h: number, c: (u: number, v: number) => number[]) => { for (let j = Math.round(y * k); j < Math.round((y + h) * k); j++) for (let i = Math.round(x * k); i < Math.round((x + w) * k); i++) { const X = i + dx, Y = j + dy; if (i >= 0 && j >= 0 && X < width && Y < height) data.set([...c((i / k - x) / w, (j / k - y) / h), 255], (Y * width + X) * 4); } };
  const flat = (...c: number[]) => () => c, pic = (id: number, K: Kind, i: number) => { const p = spec(K, i), z = p.sizes[p.sizes.length >> 1]; box(p.c[0] - z / 2, p.c[1] - z / 2, z, z, (u, v) => { const a = ART[id], o = (Math.min(59, (v * 60) | 0) * 60 + Math.min(59, (u * 60) | 0)) * 4; return [a.data[o], a.data[o + 1], a.data[o + 2]]; }); };
  if (s.off) return { width, height, data };
  [103, 262, 421].forEach((y, i) => box(0, y, 575 - 10 * i, 148, flat(20, 80, 255)));
  for (let y = 583; y < 1047; y += 4) box(0, y, 553 - (y - 583) * 0.09, 4, flat(160, 16, 0));
  [0, 1, 2].forEach((i) => { box(57 + 158.5 * i, 640, 123, 123, flat(60, 0, 0)); });
  [0, 1, 2].forEach((i) => {
    const u = s.us?.[i], t = s.them?.[i], a = s.bu?.[i], b = s.bt?.[i];
    if (u != null) pic(u, 'us', i); if (t != null) pic(t, 'them', i); if (a != null) pic(a, 'banUs', i); if (b != null) pic(b, 'banThem', i);
    if (s.chat?.[i] && u == null) box(5, 105 + 160 * i, 45, 45, flat(250, 200, 30));
    if (u != null) box(520 - 10 * i, 205 + 159 * i, 60, 45, flat(40, 220, 40)); if (t != null) box(145 + 158 * i, 730, 45, 30, flat(40, 220, 40));
    if (a != null) box(525 - 9 * i, 160 + 158 * i, 45, 45, flat(230, 5, 10)); if (b != null) box(130 + 157 * i, 775, 45, 45, flat(230, 5, 10));
  });
  if (s.coin) box(556, 106, 30, 30, flat(50, 132, 202));
  if (s.keyboard) box(0, 480, 1500, 567, flat(190, 170, 160));
  return { width, height, data };
}
const make = () => new Session(new Matcher(ART, ART));
const run = (s: Session, x: Scene, n = 4) => { let r!: Seen; for (let i = 0; i < n; i++) r = s.feed(screen(x)); return r; };
describe('чтение экрана', () => {
  it('находит игру при сдвиге, масштабе и чёрных полях', () => { for (const [k, dx, dy, pad] of [[1, 0, 0, 0], [0.6, 0, 0, 0], [0.8, 37, 28, 20], [1.15, 0, 44, 0]] as const) { const p = locate(screen({}, k, dx, dy, pad))!; expect(p, `${k}`).toBeTruthy(); expect(p.x).toBeCloseTo(dx, -1); expect(Math.abs(p.y - dy)).toBeLessThan(4); expect(p.k).toBeCloseTo(k, 1); } });
  it('на постороннем экране ничего не находит', () => { expect(locate(screen({ off: true }))).toBe(null); const f = screen({ off: true }); for (let i = 0; i < f.data.length; i += 4) f.data.set([160, 16, 0, 255], i); expect(locate(f)).toBe(null); });
  it('узнаёт бойцов во всех слотах', () => {
    const r = run(make(), { us: [1, 2, 3], them: [4, 5, 6], bu: [7, 8, 9], bt: [10, 11, 12], coin: true });
    expect(r).toMatchObject({ us: [1, 2, 3], them: [4, 5, 6], banUs: [7, 8, 9], banThem: [10, 11, 12], first: 'us', pick: true, epoch: 1, live: true });
  });
  it('отсутствующего в эталонах бойца не называет уверенно', () => { const p: Place = { x: 0, y: 0, k: 1 }; for (const id of [1, 5, 9]) { const m = new Matcher(ART.filter((a) => a.id !== id), ART); expect(m.match(patch(screen({ us: [id] }), p, 'us', 0), 'us', 0).sure).toBe(false); } });
  it('порог: слабая оценка без отрыва не уверенность', () => { expect(confident(0.74, 0.02)).toBe(false); expect(confident(0.75, 0.24)).toBe(true); expect(confident(0.85, 0.05)).toBe(false); expect(confident(0.6, 0.4)).toBe(false); });
  it('портрет без галочки не засчитан', () => { const f = screen({}); expect(view(f, { x: 0, y: 0, k: 1 }).picked.us).toEqual([false, false, false]); });
  it('одного кадра мало', () => { const s = make(); run(s, { chat: [true, true, false] }); expect(s.feed(screen({ us: [1, null, null], chat: [true, true, false] })).us[0]).toBe(null); expect(s.feed(screen({ us: [1, null, null], chat: [true, true, false] })).us[0]).toBe(1); });
  it('клавиатура и посторонний экран не стирают прочитанное', () => { const s = make(); run(s, { us: [1], them: [4], bu: [7] }); expect(run(s, { us: [1], bu: [7], keyboard: true }, 5).them[0]).toBe(4); expect(run(s, { off: true }, 8)).toMatchObject({ them: [4, null, null], live: false, epoch: 1 }); });
  it('своя строка без жёлтого значка, монетка соперника', () => { const r = run(make(), { chat: [true, false, true] }, 12); expect(r).toMatchObject({ me: 1, first: 'them' }); });
  it('после обмена местами своя строка переезжает, после пика остаётся', () => { const s = make(); run(s, { chat: [true, false, true] }); expect(run(s, { chat: [true, true, false] }).me).toBe(2); expect(run(s, { us: [null, null, 5], chat: [true, true, false] }).me).toBe(2); });
  it('новые баны начинают новый драфт', () => { const s = make(); run(s, { us: [1, 2, 3], bu: [7, 8, 9] }); const r = run(s, { chat: [true, true, false], coin: true }, 8); expect(r).toMatchObject({ epoch: 2, us: [null, null, null], banUs: [null, null, null], first: 'us', me: 2, pick: false }); });
  it('надпись поверх монетки не меняет первый ход', () => { const s = make(); run(s, { chat: [true, true, false], coin: true }); expect(run(s, { chat: [true, true, false] }, 20).first).toBe('us'); });
  it('последний пик, мелькнувший в одном кадре, не теряется', () => { const s = make(), x: Scene = { us: [1, 2, 3], them: [4, 5, null], bu: [7, 8, 9], coin: true }; run(s, x); s.feed(screen({ ...x, them: [4, 5, 6] })); expect(run(s, { off: true }, 2).them).toEqual([4, 5, 6]); });
  it('последний пик, который не узнан, спрашивается и после ухода экрана', () => { const s = new Session(new Matcher(ART.filter((a) => a.id !== 6), ART)), x: Scene = { us: [1, 2, 3], them: [4, 5, null], coin: true }; run(s, x); s.feed(screen({ ...x, them: [4, 5, 6] })); expect(run(s, { off: true }, 2).them[2]).toBe(null); expect(s.unsure().map((u) => u.kind + u.i)).toEqual(['them2']); });
  it('уезжающая клавиатура не сбивает место игры', () => { const f = screen({}); for (let y = 1018; y < 1047; y++) for (let x = 0; x < 1500; x++) f.data.set([190, 170, 160], (y * 1500 + x) * 4); expect(locate(f)).toBe(null); });
  it('незнакомого спрашивает и узнаёт после ответа', () => {
    const s = new Session(new Matcher(ART.filter((a) => a.id !== 5), ART)), x: Scene = { them: [5], coin: true };
    run(s, x); const u = s.unsure(); expect(u).toHaveLength(1); s.answer('them', 0, 5); s.matcher.learned.push({ kind: 'them', id: 5, p: u[0].p }); s.forget();
    expect(s.unsure()).toHaveLength(0); run(s, { chat: [true, true, false] }, 5); expect(run(s, { them: [5] }).them[0]).toBe(5);
  });
});
const seen = (p: Partial<Seen>): Seen => ({ epoch: 1, live: true, first: null, me: null, pick: false, us: [null, null, null], them: [null, null, null], banUs: [null, null, null], banThem: [null, null, null], ...p });
describe('слияние с экраном', () => {
  it('заполняет всё', () => { const s = applySeen(empty({ map: 1 }), null, seen({ first: 'them', me: 2, pick: true, us: [1, null, null], them: [4, null, null], banUs: [7, 8, 9], banThem: [7, 11, 12] })); expect(s).toMatchObject({ map: 1, coin: true, first: 'them', me: 2, bansDone: true, us: [1, null, null], them: [4, null, null], bans: [7, 8, 9, 7, 11, 12] }); });
  it('ручная правка остаётся, пока экран не изменился', () => { const a = seen({ us: [1, null, null] }); let s = applySeen(empty(), null, a); s = reduce(s, { t: 'fill', s: { kind: 'us', i: 0 }, id: 20 }); s = applySeen(s, a, seen({ us: [1, null, null], them: [4, null, null] })); expect(s.us[0]).toBe(20); expect(s.them[0]).toBe(4); });
  it('обмен мест не дублирует и не теряет баны', () => { const a = seen({ banUs: [1, 2, 3] }), b = seen({ banUs: [1, 3, 2] }); let s = applySeen(empty(), null, a); s = applySeen(s, a, b); expect([...s.bans.slice(0, 3)].sort()).toEqual([1, 2, 3]); });
  it('промежуточный кадр обмена не теряет бан', () => { const a = seen({ banUs: [1, 2, 3] }), m = seen({ banUs: [1, 3, 3] }), b = seen({ banUs: [1, 3, 2] }); let s = applySeen(empty(), null, a); s = applySeen(s, a, m); expect([...s.bans.slice(0, 3)].sort()).toEqual([1, 2, 3]); s = applySeen(s, m, b); expect([...s.bans.slice(0, 3)].sort()).toEqual([1, 2, 3]); });
  it('новый драфт стирает старый, первое подключение начатый руками не трогает', () => { const a = seen({ us: [1, 2, 3] }), s = applySeen(empty({ map: 5 }), null, a); expect(s.map).toBe(5); expect(applySeen(s, a, seen({ epoch: 2 }))).toMatchObject({ map: null, us: [null, null, null], coin: false }); });
  it('отменяется', () => { const s = applySeen(empty({ map: 5 }), null, seen({ us: [1, null, null] })); expect(reduce(s, { t: 'undo' }).us[0]).toBe(null); });
  it('без изменений состояние то же самое', () => { const a = seen({ us: [1, null, null] }), s = applySeen(empty(), null, a); expect(applySeen(s, a, { ...a })).toBe(s); });
});
