import type { BlobStore } from '../ports/blob-store.js';
import type { Runtime } from '../ports/runtime.js';
import type { UploadStore } from '../ports/upload-store.js';

export interface UploadDeps {
  uploads: UploadStore;
  blobs: BlobStore;
  runtime: Runtime;
}
