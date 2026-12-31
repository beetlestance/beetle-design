import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { closedPolicy, inlineScript } from './build/inline.js';
import { previewPage } from './build/preview.js';
import pkg from '../package.json' with { type: 'json' };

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

const page = (title: string, code: string) =>
  '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
  `<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n` +
  `</head>\n<body><script>${code}</script></body>\n</html>\n`;

async function frames() {
  const live = await inlineScript('frame/runtime.ts');
  const file = (name: string, html: string) => {
    const hash = createHash('sha256').update(html).digest('hex').slice(0, 12);
    return { path: `/frame/${name}.${hash}.html`, html };
  };
  return {
    scripts: [live],
    live: file('index', page('Design frame', live.code)),
  };
}

let built: ReturnType<typeof frames> | undefined;
const builtFrames = () => (built ??= frames());

const inlineFrame: Plugin = {
  name: 'design-frame-inline',
  apply: 'build',
  async config() {
    const { live } = await builtFrames();
    return { define: { __FRAMES__: JSON.stringify({ live: live.path }) } };
  },
  async closeBundle() {
    const { scripts, live } = await builtFrames();
    await mkdir(resolve(outDir, 'frame'), { recursive: true });
    await writeFile(resolve(outDir, `.${live.path}`), live.html);
    await writeFile(
      resolve(outDir, '../frame-headers.conf'),
      '# Written by the web build (web/vite.config.ts): the design frames admit only their inline scripts.\n' +
        `add_header Content-Security-Policy "${closedPolicy(scripts)}; frame-ancestors 'self'" always;\n` +
        'include /etc/nginx/snippets/common-headers.conf;\n' +
        // Named by what they hold. Not "always", which would keep a 404 as well.
        'add_header Cache-Control "private, max-age=31536000, immutable";\n',
    );
  },
};

/** The version this build of the page is, for `app/upgrade.ts`. A development server's has none. */
const pageVersion: Plugin = {
  name: 'page-version',
  apply: 'build',
  config: () => ({ define: { __APP_VERSION__: JSON.stringify(pkg.version) } }),
};

/** `dist/preview.html`, which the backend's build takes along (tools/build-backend.ts). */
const preview: Plugin = {
  name: 'design-preview',
  apply: 'build',
  async closeBundle() {
    await writeFile(resolve(outDir, '../preview.html'), await previewPage());
  },
};

// In development the backend listens on 127.0.0.1:4571. changeOrigin sends that as the Host,
// which the backend's exact Host check accepts; in the image Nginx forwards the public Host.
const backendPort = Number(process.env.BEETLE_DESIGN_LISTEN_PORT || 4571);
const target = `http://127.0.0.1:${backendPort}`;
export default defineConfig({
  root: here,
  plugins: [frameCors, react(), inlineFrame, pageVersion, preview],
  server: {
    port: 4570,
    strictPort: true,
    proxy: {
      '/api': { target, changeOrigin: true },
      '^/mcp$': { target, changeOrigin: true },
      '/oauth/': { target, changeOrigin: true },
      '/.well-known/oauth-': { target, changeOrigin: true },
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
    assetsDir: 'assets',
  },
});
