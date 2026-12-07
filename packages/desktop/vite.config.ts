import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Tauri sabit port ister (tauri.conf.json ile eşleşir)
export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      '@cizer/core': r('../core/src/index.ts'),
      '@cizer/ui': r('../ui/src/index.ts'),
    },
  },
  server: {
    port: 1420,
    strictPort: true,
  },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    outDir: 'dist',
  },
});
