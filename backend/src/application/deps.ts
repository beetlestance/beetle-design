import type { BlobStore } from '../ports/blob-store.js';
import type { Images } from '../ports/images.js';
import type { Runtime } from '../ports/runtime.js';
import type { UploadStore } from '../ports/upload-store.js';

/** A seal in progress. Lives in memory: after a restart the upload is open again and can be resealed. */
export interface SealJob {
  checked: number;
  total: number;
  /** Set when checking stopped for a reason that is not the bundle's fault. */
  failed?: string;
  /** Settles when checking ends, whatever the outcome; the status says which. */
  done?: Promise<void>;
}

export interface UploadDeps {
  uploads: UploadStore;
  blobs: BlobStore;
  images: Images;
  runtime: Runtime;
  jobs: Map<string, SealJob>;
}
