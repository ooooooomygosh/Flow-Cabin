import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'chrome140',
    outDir: 'dist',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  server: { port: 5188, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5189, strictPort: true, host: '127.0.0.1' },
});
