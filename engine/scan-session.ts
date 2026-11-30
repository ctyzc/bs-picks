// Память чтения: кадры приходят по одному, слот меняется только по устойчивому и уверенному ответу.
import { type Frame, type Guess, type Hit, type Kind, locate, Matcher, nameMask, onPanel, type Patch, patch, type Place, view } from './scan.ts';
import type { Side } from './draft.ts';

export interface Unsure { kind: Kind; i: number; top: Hit[]; p: Patch }
export interface Seen {
  /** Номер драфта: растёт, когда на экране начались новые баны. 0 — драфта ещё не было. */
  epoch: number; live: boolean; first: Side | null; me: number | null; pick: boolean;
  us: (number | null)[]; them: (number | null)[]; banUs: (number | null)[]; banThem: (number | null)[];
}
interface Cell { value: number | null; cand: number | null; n: number; doubt: number; last: Patch | null; res: Guess | null; unsure: Unsure | null }
const cell = (): Cell => ({ value: null, cand: null, n: 0, doubt: 0, last: null, res: null, unsure: null });
const KINDS: Kind[] = ['us', 'them', 'banUs', 'banThem'];
const diff = (a: Patch, b: Patch) => { let s = 0; for (let i = 0; i < a.d.length; i += 3) s += Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]); return s / a.d.length; };
/** Значение принимается, когда держится n кадров подряд. */
class Stable<T> { v: T | null = null; private c: T | null = null; private n = 0; put(x: T | null, need: number) { if (x === null) { this.c = null; this.n = 0; return; } this.n = x === this.c ? this.n + 1 : 1; this.c = x; if (this.n >= need) this.v = x; } }
export class Session {
  matcher: Matcher; place: Place | null = null; name: Patch | null = null;
  private size = ''; private epoch = 0; private cells = KINDS.map(() => [cell(), cell(), cell()]); private first = new Stable<Side>(); private me = new Stable<number>(); private fresh = 0; private pick = false; private gone = 0;
  constructor(m: Matcher) { this.matcher = m; }
  /** После ответа пользователя спорные слоты узнаются заново. */
  forget() { for (const c of this.cells.flat()) c.res = c.last = null; }
  /** Экран драфта ушёл. Последний пик виден около секунды: что узнано хотя бы раз, принимаем, спорное спрашиваем. */
  private close() {
    this.cells.slice(0, 2).forEach((r, ki) => r.forEach((c, i) => { if (c.value !== null || !c.res || !c.last) return; if (c.cand !== null) { c.value = c.cand; c.unsure = null; } else if (!c.unsure) c.unsure = { kind: KINDS[ki], i, top: c.res.top, p: c.last }; }));
  }
  private clear() { this.cells = KINDS.map(() => [cell(), cell(), cell()]); this.first = new Stable(); this.me = new Stable(); this.pick = false; this.name = null; this.fresh = 0; }
  feed(f: Frame): Seen {
    const size = f.width + 'x' + f.height;
    if (size !== this.size) { this.place = null; this.size = size; }
    if (!this.place || !onPanel(f, this.place)) this.place = locate(f) ?? this.place;
    const p = this.place; if (!p) return this.seen(false);
    const v = view(f, p), all = v.rows.every(Boolean), on = [v.picked.us, v.foes ? v.picked.them : [], v.banned.us, v.foes ? v.banned.them : []], any = on.flat().some(Boolean);
    if (!v.rows.some(Boolean) || (!v.foes && !any)) { if (++this.gone === 2) this.close(); return this.seen(false); }
    this.gone = 0;
    // новый драфт: экран виден целиком, жёлтые значки есть, а ни галочек, ни банов нет
    if (all && v.foes && !any && v.chat.some(Boolean) && this.cells.flat().some((c) => c.value !== null || c.unsure)) { if (++this.fresh >= 5) { this.clear(); this.epoch++; } } else this.fresh = 0;
    if (!this.epoch && all && v.foes && (any || v.chat.some(Boolean))) this.epoch = 1;
    if (!this.epoch) return this.seen(false);
    if (this.fresh) return this.seen(true);
    if (all && v.foes && (any || v.chat.some(Boolean))) { /* монетку может закрыть надпись, поэтому без красной монетки ждём дольше, а решив, не меняем */ if (!this.first.v) this.first.put(v.coin ? 'us' : 'them', v.coin || v.badge ? 3 : 10); this.name = nameMask(f, p); }
    // жёлтый значок есть у тиммейтов, пока они не взяли бойца; у своей строки его нет
    if (all) { const free = [0, 1, 2].filter((i) => !v.picked.us[i]), mine = free.filter((i) => !v.chat[i]); this.me.put(mine.length === 1 && free.length > 1 ? mine[0] : null, 3); }
    if (on[0].some(Boolean) || on[1].some(Boolean) || on[3].some(Boolean)) this.pick = true;
    KINDS.forEach((k, ki) => on[ki].forEach((ok, i) => {
      const c = this.cells[ki][i]; if (!ok) return;
      const a = patch(f, p, k, i);
      if (!c.res || !c.last || diff(a, c.last) > 4) { c.res = this.matcher.match(a, k, i); c.last = a; c.doubt = 0; /* портрет ещё появляется: спрашивать рано */ }
      const g = c.res;
      if (g.sure) { c.doubt = 0; c.n = g.id === c.cand ? c.n + 1 : 1; c.cand = g.id; if (c.n >= 2) { c.value = g.id; c.unsure = null; } }
      else { c.n = 0; c.cand = null; if (c.value === null && ++c.doubt >= (ki < 2 ? 2 : 4)) c.unsure = { kind: k, i, top: g.top, p: a }; }
    }));
    return this.seen(true);
  }
  private seen(live: boolean): Seen {
    const [us, them, banUs, banThem] = this.cells.map((r) => r.map((c) => c.value));
    return { epoch: this.epoch, live, first: this.first.v, me: this.me.v, pick: this.pick, us, them, banUs, banThem };
  }
  unsure(): Unsure[] { return this.cells.flat().flatMap((c) => (c.unsure ? [c.unsure] : [])); }
  /** Пользователь сам назвал бойца в спорном слоте. */
  answer(kind: Kind, i: number, id: number) { const c = this.cells[KINDS.indexOf(kind)][i]; c.value = id; c.unsure = null; }
}
