import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fsBlobStore } from '../src/adapters/blobs/fs-blob-store.js';
import { blobStoreContract } from './blob-store-contract.js';

describe('data volume blob store', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });
  blobStoreContract(
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'beetle-design-blobs-'));
      dirs.push(dir);
      return fsBlobStore(dir);
    },
    { largeBytes: 9 * 1024 * 1024 },
  );
});
