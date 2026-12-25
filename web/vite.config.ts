import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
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

/** axe-core's licence notice, which its licence (MPL-2.0) keeps with every copy; minifying drops it. */
async function axeNotice() {
  const source = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  const notice = /^\/\*![^]*?\*\/\n/.exec(source)?.[0];
  if (!notice?.includes('Mozilla Public')) throw new Error('axe-core has no licence notice to keep');
  return notice;
}

const page = (title: string, code: string) =>
  '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
  `<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n` +
  `</head>\n<body><script>${code}</script></body>\n</html>\n`;

/* The built frames: the live page and the check page (the same runtime with the checks and
   axe-core), each one page with its script inline, and the Nginx headers for both. Their origin is
   opaque, so a request they made would carry no cookie, and a sign-in proxy in front of the
   installation would refuse it; with nothing to fetch, they work behind any proxy. The policy
   admits exactly these scripts by their hashes (dist/frame-headers.conf, an Nginx snippet). A file's
   name holds its hash, so the browser asks for it once and not for every cell of a Matrix. */
async function frames() {
  const [live, check] = await Promise.all([
    inlineScript('frame/runtime.ts'),
    inlineScript('frame/check.ts', await axeNotice()),
  ]);
  const file = (name: string, html: string) => {
    const hash = createHash('sha256').update(html).digest('hex').slice(0, 12);
    return { path: `/frame/${name}.${hash}.html`, html };
  };
  return {
    scripts: [live, check],
    live: file('index', page('Design frame', live.code)),
    check: file('check', page('Design check frame', check.code)),
  };
}

let built: ReturnType<typeof frames> | undefined;
const builtFrames = () => (built ??= frames());

const inlineFrame: Plugin = {
  name: 'design-frame-inline',
  apply: 'build',
  async config() {
    const { live, check } = await builtFrames();
    return { define: { __FRAMES__: JSON.stringify({ live: live.path, check: check.path }) } };
  },
  async closeBundle() {
    const { scripts, live, check } = await builtFrames();
    await mkdir(resolve(outDir, 'frame'), { recursive: true });
    for (const { path, html } of [live, check]) await writeFile(resolve(outDir, `.${path}`), html);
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
export default defineConfig({
  root: here,
  plugins: [frameCors, react(), inlineFrame, pageVersion, preview],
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
