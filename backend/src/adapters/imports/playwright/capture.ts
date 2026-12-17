/* What both Playwright inputs, a JSON report and snapshot folders, reduce to. */

/** Which test (spec file and title path) in which project. */
export interface TestRef {
  /** The spec file, relative to Playwright's test folder. */
  file: string;
  /** Describe titles, then the test title (snapshot folders: the snapshot name alone). */
  titlePath: string[];
  project: string;
}

/** The images Playwright attaches when a screenshot comparison fails, besides the expected one. */
export interface Evidence {
  /** Absolute paths, already checked to be files inside the folder. */
  actual?: string;
  diff?: string;
}

/** One screenshot: which test took it, its attachment name, and where it is. */
export interface Capture extends TestRef {
  /** The attachment's name without `.png`; empty for Playwright's own `screenshot`. */
  name: string;
  /** Absolute path, already checked to be a file inside the folder. */
  source: string;
  /** How a refusal names it. */
  label: string;
  /** A failed comparison: `source` is the expected image, these are this run's. */
  evidence?: Evidence;
  /** The accessibility scans attached after it, parsed but not yet checked. */
  scans: Scan[];
}

/** An `accessibility-scan-results` attachment: axe-core's results, as JSON. */
export interface Scan {
  results: unknown;
  label: string;
}

/** A test that ran (was not skipped) in a project, screenshot or not. */
export interface Run extends TestRef {
  failed: boolean;
}

/** A test skipped with `test.fixme(…, 'reason')`. */
export interface Fixme extends TestRef {
  reason: string;
}

export interface Found {
  captures: Capture[];
  runs: Run[];
  fixmes: Fixme[];
  /** Every test skipped in a project, `test.fixme` included: that project expects nothing of it. */
  skipped: TestRef[];
  /** The input that was read, for the notes: the report file or "snapshot folders". */
  input: string;
  /** Files read besides the screenshots (the report), for the bundle's time. */
  inputs: string[];
  /** Notes on what was left out, each a sentence. */
  notes: string[];
}

export const testKey = (t: { file: string; titlePath: readonly string[] }) => [t.file, ...t.titlePath].join('\u0000');
export const plural = (count: number, one: string) => `${count.toLocaleString('en')} ${one}${count === 1 ? '' : 's'}`;
export const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
