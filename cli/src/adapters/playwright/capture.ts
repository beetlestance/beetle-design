/* What both Playwright inputs, a JSON report and snapshot folders, reduce to. */

/** One screenshot: which test (file and title path) took it, in which project, and where it is. */
export interface Capture {
  /** The spec file, relative to Playwright's test folder. */
  file: string;
  /** Describe titles, then the test title (snapshot folders: the snapshot name alone). */
  titlePath: string[];
  project: string;
  /** Empty for a test's own screenshot; the attachment name for any other. */
  variant: string;
  /** Absolute path, already checked to be a file inside the folder. */
  source: string;
  /** How a refusal names it. */
  label: string;
}

/** A test that ran (was not skipped) in a project, screenshot or not. */
export interface Run {
  file: string;
  titlePath: string[];
  project: string;
  failed: boolean;
}

export interface Found {
  captures: Capture[];
  runs: Run[];
  /** The input that was read, for the notes: the report file or "snapshot folders". */
  input: string;
  /** Files read besides the screenshots (the report), for the bundle's time. */
  inputs: string[];
  /** Notes on what was left out, each a sentence. */
  notes: string[];
}

export const testKey = (t: { file: string; titlePath: readonly string[] }) => [t.file, ...t.titlePath].join('\u0000');
export const plural = (count: number, one: string) => `${count.toLocaleString('en')} ${one}${count === 1 ? '' : 's'}`;
