import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/* The design frame is a sandboxed, opaque-origin document, so its module scripts are fetched
   with CORS from origin "null". In development, answer those and only those; in the image Nginx
   does the same for the runtime's file. */
const frameCors: Plugin = {
  name: 'design-frame-cors',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (
        request.headers.origin === 'null' &&
        /^\/(frame\/|@vite\/|@id\/|@react-refresh|node_modules\/|@fs\/[^?]*\/node_modules\/vite\/)/.test(
          request.url ?? '',
        )
      )
        response.setHeader('access-control-allow-origin', 'null');
      next();
    });
  },
};

// In development the backend listens on 127.0.0.1:4571. changeOrigin sends that as the Host,
// which the backend's exact Host check accepts; in the image Nginx forwards the public Host.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [frameCors, react()],
  server: { port: 4570, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:4571', changeOrigin: true } } },
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
    assetsDir: 'assets',
    // Two pages: the app, and the frame its designs are drawn in. The frame needs no preload
    // helper: it is one script.
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        app: resolve(import.meta.dirname, 'index.html'),
        frame: resolve(import.meta.dirname, 'frame/index.html'),
      },
    },
  },
});
