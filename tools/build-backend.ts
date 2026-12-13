import { build } from 'tsup';

// One bundle per entry; contracts and Fastify are inlined so the image needs no node_modules.
await build({
  entry: { main: 'backend/src/bootstrap/main.ts', setup: 'backend/src/bootstrap/setup.ts' },
  outDir: 'dist/backend',
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  bundle: true,
  noExternal: [/.*/],
  removeNodeProtocol: false,
  splitting: false,
  clean: true,
  banner: {
    js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
  },
});
