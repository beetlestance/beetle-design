import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, defineConfig, type Plugin, type Rollup } from 'vite';
import react from '@vitejs/plugin-react';

const here = import.meta.dirname;
const outDir = resolve(here, '../dist/web');

/* The design frame is a sandboxed, opaque-origin document. In development it loads the runtime as
   modules, fetched with CORS from origin "null": answer those and only those. The build inlines
   the runtime instead (below), so the frame makes no request at all. */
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

const policy = (hash: string) =>
  `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; font-src data:; ` +
  `base-uri 'none'; form-action 'none'; frame-ancestors 'self'`;

/* The built frame: one page with the runtime inline, and the Nginx headers for it. Its origin is
   opaque, so a request it made would carry no cookie, and a sign-in proxy in front of the
   installation would refuse it; with nothing to fetch, the frame works behind any proxy. The
   policy admits exactly this script by its hash (dist/frame-headers.conf, an Nginx snippet). */
const inlineFrame: Plugin = {
  name: 'design-frame-inline',
  apply: 'build',
  async closeBundle() {
    const built = (await build({
      configFile: false,
      root: here,
      logLevel: 'warn',
      build: {
        write: false,
        minify: true,
        lib: { entry: resolve(here, 'frame/runtime.ts'), formats: ['iife'], name: 'beetleDesignFrame' },
      },
    })) as Rollup.RollupOutput | Rollup.RollupOutput[];
    const chunk = (Array.isArray(built) ? built[0] : built)?.output[0];
    if (!chunk || chunk.type !== 'chunk') throw new Error('the frame runtime did not build');
    const code = chunk.code.trim().replace(/<\/(script)/gi, '<\\/$1');
    const hash = createHash('sha256').update(code).digest('base64');
    await mkdir(resolve(outDir, 'frame'), { recursive: true });
    await writeFile(
      resolve(outDir, 'frame/index.html'),
      '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Design frame</title>\n' +
        `</head>\n<body><script>${code}</script></body>\n</html>\n`,
    );
    await writeFile(
      resolve(outDir, '../frame-headers.conf'),
      '# Written by the web build (web/vite.config.ts): the design frame admits only its inline runtime.\n' +
        `add_header Content-Security-Policy "${policy(hash)}" always;\n` +
        'include /etc/nginx/snippets/common-headers.conf;\n' +
        'add_header Cache-Control "no-cache" always;\n',
    );
  },
};

// In development the backend listens on 127.0.0.1:4571. changeOrigin sends that as the Host,
// which the backend's exact Host check accepts; in the image Nginx forwards the public Host.
export default defineConfig({
  root: here,
  plugins: [frameCors, react(), inlineFrame],
  server: {
    port: 4570,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:4571', changeOrigin: true },
      '^/mcp$': { target: 'http://127.0.0.1:4571', changeOrigin: true },
      '/oauth/': { target: 'http://127.0.0.1:4571', changeOrigin: true },
      '/.well-known/oauth-': { target: 'http://127.0.0.1:4571', changeOrigin: true },
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
    assetsDir: 'assets',
  },
});
