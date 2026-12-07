import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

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
    port: 5174,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    outDir: 'dist',
  },
});
