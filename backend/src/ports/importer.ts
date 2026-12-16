import type { SourceFile } from '../domain/bundle.js';
import type { Outcome } from '../domain/upload.js';

export const importFormats = ['bundle', 'beetle-lab', 'playwright'] as const;
export type ImportFormat = (typeof importFormats)[number];

export interface ConvertOptions {
  format: ImportFormat;
  /** The revision label for the Beetle Lab and Playwright formats; a bundle's manifest gives its own. */
  revision: string;
  /** Beetle Lab only: a folder inside the archive, from its top, holding board exports. */
  boards?: string;
}

/** What an archive became: a bundle's files, readable piece by piece, and what a dry run reports. */
export interface ConvertedBundle {
  product: { name: string; revision: string };
  counts: { cases: number; shots: number; boards: number };
  files: SourceFile[];
  /** Sentences on what the conversion left out or found, as the command line printed them. */
  notes: string[];
}

/** One import's own folder under staging: the received archive and what it unpacks to. */
export interface ImportWorkspace {
  /** Stores the body as it arrives, hashing it; refuses it past the size limit. */
  receive(body: AsyncIterable<Uint8Array>): Promise<Outcome<{ size: number; sha256: string }>>;
  /** Unpacks the received archive with the page reader's rules and converts it to a bundle. */
  convert(options: ConvertOptions): Promise<Outcome<ConvertedBundle>>;
  /** Deletes the folder and everything in it. */
  remove(): Promise<void>;
}

export interface Importer {
  /** The most bytes one archive may have. */
  readonly archiveBytes: number;
  open(): Promise<ImportWorkspace>;
}
