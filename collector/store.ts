// Хранилище в ветке data. Тегов игроков здесь нет: только бойцы, карта, ранг, исход, баны.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import type { DraftSet } from './sets.ts';

/** Строка: карта, ранг×10, 3+3 бойца, 3+3 бана (255 = нет), победы A/B (по 4 бита). */
export const ROW = 15;
export const KEEP_DAYS = 21;
export interface Row { day: string; map: number; rank: number; a: number[]; b: number[]; bans: number[]; winsA: number; winsB: number }
export interface MapInfo { id: number; name: string; mode: string }

export const hash32 = (s: string) => createHash('sha256').update(s).digest().readUInt32LE(0);
export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

export class Store {
  dir: string;
  maps: MapInfo[];
  private buf = new Map<string, number[]>();
  private seen = new Map<string, Set<number>>();
  private stats = new Map<string, Record<string, number[]>>();
  added = 0; dup = 0;

  constructor(dir: string) {
    this.dir = dir;
    for (const d of ['rows', 'seen', 'stats']) mkdirSync(`${dir}/${d}`, { recursive: true });
    this.maps = existsSync(`${dir}/maps.json`) ? JSON.parse(readFileSync(`${dir}/maps.json`, 'utf8')) : [];
  }
  private readGz(p: string) { return existsSync(p) ? gunzipSync(readFileSync(p)) : Buffer.alloc(0); }
  private load(day: string) {
    if (this.seen.has(day)) return;
    const s = this.readGz(`${this.dir}/seen/${day}.gz`);
    const set = new Set<number>();
    for (let i = 0; i + 4 <= s.length; i += 4) set.add(s.readUInt32LE(i));
    this.seen.set(day, set);
    this.buf.set(day, [...this.readGz(`${this.dir}/rows/${day}.gz`)]);
    const st = this.readGz(`${this.dir}/stats/${day}.gz`);
    this.stats.set(day, st.length ? JSON.parse(st.toString()) : {});
  }
  private mapIndex(s: DraftSet) {
    let i = this.maps.findIndex((m) => m.id === s.mapId);
    if (i < 0) { i = this.maps.length; this.maps.push({ id: s.mapId, name: s.map, mode: s.mode }); }
    return i;
  }
  add(s: DraftSet, now: number): boolean {
    if (now - s.time > KEEP_DAYS * 864e5) return false;
    const day = dayOf(s.time);
    this.load(day);
    const h = hash32(s.key), seen = this.seen.get(day)!;
    if (seen.has(h)) { this.dup++; return false; }
    const ids = [...s.a, ...s.b];
    const m = this.mapIndex(s);
    if (m > 254 || ids.some((i) => i < 0 || i > 254)) return false;
    seen.add(h);
    const pad = (x: number[]) => [0, 1, 2].map((i) => (x[i] >= 0 && x[i] < 255 ? x[i] : 255));
    this.buf.get(day)!.push(m, Math.round(s.rank * 10), ...ids, ...pad(s.bansA), ...pad(s.bansB), (Math.min(s.winsA, 15) << 4) | Math.min(s.winsB, 15));
    const st = this.stats.get(day)!;
    for (const p of s.players) {
      if (!p.rounds) continue;
      const c = (st[`${m}:${p.id}`] ??= [0, 0, 0, 0, 0, 0]);
      [p.rounds, p.kills, p.deaths, p.dmg, p.heal, p.taken].forEach((v, i) => (c[i] += v));
    }
    this.added++;
    return true;
  }
  save(now: number) {
    for (const [day, set] of this.seen) {
      const b = Buffer.alloc(set.size * 4);
      let i = 0;
      for (const h of set) { b.writeUInt32LE(h, i); i += 4; }
      writeFileSync(`${this.dir}/seen/${day}.gz`, gzipSync(b));
      writeFileSync(`${this.dir}/rows/${day}.gz`, gzipSync(Buffer.from(this.buf.get(day)!)));
      writeFileSync(`${this.dir}/stats/${day}.gz`, gzipSync(JSON.stringify(this.stats.get(day))));
    }
    writeFileSync(`${this.dir}/maps.json`, JSON.stringify(this.maps, null, 1));
    const min = dayOf(now - KEEP_DAYS * 864e5);
    for (const d of ['rows', 'seen', 'stats'])
      for (const f of readdirSync(`${this.dir}/${d}`)) if (f.slice(0, 10) < min) rmSync(`${this.dir}/${d}/${f}`);
  }
}

export function* readRows(dir: string): Generator<Row> {
  for (const f of readdirSync(`${dir}/rows`).filter((x) => x.endsWith('.gz')).sort()) {
    const b = gunzipSync(readFileSync(`${dir}/rows/${f}`));
    for (let i = 0; i + ROW <= b.length; i += ROW)
      yield { day: f.slice(0, 10), map: b[i], rank: b[i + 1] / 10, a: [b[i + 2], b[i + 3], b[i + 4]], b: [b[i + 5], b[i + 6], b[i + 7]],
        bans: [...b.subarray(i + 8, i + 14)].filter((x) => x !== 255), winsA: b[i + 14] >> 4, winsB: b[i + 14] & 15 };
  }
}
