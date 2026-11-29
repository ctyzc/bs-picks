// Локальный запуск worker для проверки: node tools/dev-api.ts (порт 5300).
import http from 'node:http';
import { handle } from '../worker/index.ts';
const env = { BS_API_KEY: process.env.BS_API_KEY ?? 'test-key', BS_API_BASE: process.env.BS_API_BASE, ORIGINS: 'http://localhost:5199' };
http.createServer(async (q, r) => {
  const res = await handle(new Request('http://localhost:5300' + q.url, { method: q.method, headers: q.headers as Record<string, string> }), env);
  r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(await res.text());
}).listen(5300);
