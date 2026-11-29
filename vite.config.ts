import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
export default defineConfig({ root: 'web', base: './', plugins: [preact()], build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' }, worker: { format: 'es' } });
