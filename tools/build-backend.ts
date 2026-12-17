import { build } from 'tsup';

// One bundle per entry with everything inlined except sharp, whose native libvips build the image
// installs into /app/node_modules for its own platform (Dockerfile, backend-deps). `copy-blobs`
// is the operator's copy to S3-compatible storage (docs/system/storage.md).
await build({
  entry: { main: 'backend/src/bootstrap/main.ts', 'copy-blobs': 'backend/src/bootstrap/copy-blobs.ts' },
  outDir: 'dist/backend',
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  bundle: true,
  noExternal: [/^(?!sharp$)/],
  external: ['sharp'],
  removeNodeProtocol: false,
  splitting: false,
  clean: true,
  banner: {
    js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
  },
});
