import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 9527,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
  },
});
