import type { BundleFile } from '../domain/bundle.js';

/** The sample project shipped in the image, and whether this installation has installed it. */
export interface SampleBundle {
  /** Every file of the sample bundle with its size, SHA-256 and bytes. */
  files(): Promise<BundleFile[]>;
  /** True once the sample has been installed here, even if its project was removed since. */
  installed(): Promise<boolean>;
  recordInstalled(): Promise<void>;
}
