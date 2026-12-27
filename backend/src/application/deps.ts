import type { BlobStore } from '../ports/blob-store.js';
import type { DesignStore } from '../ports/design-store.js';
import type { Images } from '../ports/images.js';
import type { Runtime } from '../ports/runtime.js';
import type { UploadStore } from '../ports/upload-store.js';
import type { Publisher } from './publisher.js';

/** A seal in progress. Lives in memory: after a restart the upload is open again and can be resealed. */
export interface SealJob {
  checked: number;
  total: number;
  /** Who asked: judged again as the revision is published. Unset for the sample. */
  by?: Publisher;
  /** Set when checking stopped for a reason that is not the bundle's fault. */
  failed?: string;
  /** Settles when checking ends, whatever the outcome; the status says which. */
  done?: Promise<void>;
}

export interface UploadDeps {
  /** For the design's version an upload says it was built from. */
  designs: Pick<DesignStore, 'named'>;
  uploads: UploadStore;
  blobs: BlobStore;
  images: Images;
  runtime: Runtime;
  jobs: Map<string, SealJob>;
  /** After a revision is published: old screenshots may now be due. Unset for the sample. */
  published?: (projectId: string) => void;
}
