import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { SITE, WORKER } from './web/api-url.ts';
// сервер профилей отвечает только нашему сайту, поэтому в предпросмотре запрос идёт через прокси
const proxy = { '/profile-api': { target: WORKER, changeOrigin: true, headers: { origin: SITE }, rewrite: (p: string) => p.replace(/^\/profile-api/, '') } };
export default defineConfig({ root: 'web', base: './', plugins: [preact()], server: { proxy }, preview: { proxy }, build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' }, worker: { format: 'es' } });
