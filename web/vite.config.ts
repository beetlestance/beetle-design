import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the backend listens on 127.0.0.1:4571. changeOrigin sends that as the Host,
// which the backend's exact Host check accepts; in the image Nginx forwards the public Host.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: { port: 4570, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:4571', changeOrigin: true } } },
  build: { outDir: '../dist/web', emptyOutDir: true, assetsDir: 'assets' },
});
