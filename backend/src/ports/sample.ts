import type { BundleFile } from '../domain/bundle.js';

/** The sample project shipped in the image, and what this installation recorded about it. */
export interface SampleBundle {
  /** Every file of the sample bundle with its size, SHA-256 and bytes. */
  files(): Promise<BundleFile[]>;
  /** True once the sample has been installed here, even if its project was removed since. */
  installed(): Promise<boolean>;
  recordInstalled(): Promise<void>;
  /** Forgets that the sample was installed, so startup installs it again: only when the move found
      it never removed (its old project also holds the owner's pushes). */
  forgetInstalled(): Promise<void>;
  /** True once the one-time move from project `sample` to `_sample` has run here. */
  moved(): Promise<boolean>;
  recordMoved(): Promise<void>;
}

/** The sample design shipped in the image (D2), and whether it was installed here once. */
export interface SampleDesign {
  /** Every file of the sample design as text, sorted by path. */
  files(): Promise<{ path: string; text: string }[]>;
  installed(): Promise<boolean>;
  recordInstalled(): Promise<void>;
}
