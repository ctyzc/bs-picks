import { describe, expect, it } from 'vitest';
import { apiUrl, SITE, WORKER } from '../web/api-url.ts';
import { readFileSync } from 'node:fs';
describe('адрес сервера профилей', () => {
  it('есть всегда: на сайте, в предпросмотре и при пустой переменной сборки', () => {
    expect(apiUrl({})).toBe(WORKER); expect(apiUrl({ VITE_API: '' })).toBe(WORKER); expect(apiUrl({ VITE_API: '  ' })).toBe(WORKER);
    expect(apiUrl({ DEV: true })).toBe('/profile-api'); expect(apiUrl({ VITE_API: 'https://x.dev', DEV: true })).toBe('https://x.dev');
  });
  it('сервер принимает именно наш сайт, и только его', () => { expect(readFileSync('worker/wrangler.jsonc', 'utf8')).toContain(`"ORIGINS": "${SITE}"`); });
});
