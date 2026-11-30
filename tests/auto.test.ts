import { afterEach, describe, expect, it, vi } from 'vitest';
import { pull, type Link } from '../web/auto.ts';
afterEach(() => vi.unstubAllGlobals());
const bmp = () => ({ close: vi.fn() }) as unknown as ImageBitmap;
const ok = (seq: number) => new Response(new Blob(['x']), { status: 200, headers: { 'X-Seq': String(seq) } });
async function run(answers: (() => Response | Error)[]) {
  vi.stubGlobal('createImageBitmap', async () => bmp()); const links: Link[] = [], urls: string[] = []; let n = 0, frames = 0;
  await pull(() => n < answers.length, () => { frames++; }, (l) => { links.push(l); }, (async (u: string) => { urls.push(u); const a = answers[n++](); if (a instanceof Error) throw a; return a; }) as unknown as typeof fetch, async () => {});
  return { links, urls: urls.map((u) => u.split('after=')[1]), frames };
}
describe('кадры от «Драфта»', () => {
  it('просит кадр новее последнего', async () => { const r = await run([() => ok(5), () => ok(6), () => ok(7), () => ok(8)]); expect(r.urls).toEqual(['-1', '5', '6', '7']); expect(r.frames).toBe(3); });
  it('нет картинки, нет приложения, потом снова есть', async () => { const r = await run([() => ok(1), () => new Response(null, { status: 204 }), () => new TypeError('x'), () => ok(1), () => ok(2)]); expect(r.links).toEqual(['ok', 'ipad', 'app', 'ok']); expect(r.urls).toEqual(['-1', '1', '-1', '-1', '1']); });
  it('битый кадр не роняет цикл', async () => { let k = 0; vi.stubGlobal('createImageBitmap', async () => { if (!k++) throw new Error('bad'); return bmp(); }); const l: Link[] = []; let n = 0; await pull(() => n < 3, () => {}, (x) => { l.push(x); }, (async () => { n++; return ok(n); }) as unknown as typeof fetch, async () => {}); expect(l).toContain('app'); expect(l).toContain('ok'); });
});
