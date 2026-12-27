/* What browsers found on a design (docs/system/designs.md#kept-results), one row a name. Implemented
   by the SQLite and PostgreSQL adapters. */

export interface StoredResult {
  name: string;
  /** The browser that found it, as it named itself. */
  browser: string;
  /** The result as JSON. */
  body: string;
}

/** What one project may keep; past any of these the least recently used go first. */
export interface ResultLimits {
  rows: number;
  bytes: number;
  /** A result not read or written since then is dropped. */
  usedSince: string;
}

export interface ResultStore {
  render?: {
    pending(project: string): boolean;
    enqueue(
      project: string,
      pair?: { project: string; direction?: string | undefined; version: string; against: string },
    ): void;
  };
  /** Differs after a comparison (`w|`) is kept or dropped for the project, told without reading the
      results: the only kind a review's answer is made of. A browser keeps checks all the while it
      has the design open. */
  stamp(projectId: string): Promise<string>;
  /** Those of these names that are kept; a read counts as a use, noted at most once a day. */
  find(projectId: string, names: readonly string[], now: Date): Promise<StoredResult[]>;
  /** Keeps each under its name, replacing what was there, except that a comparison once said to
      differ stays so; then drops what is past the limits. `missing` when the design is gone. */
  keep(
    projectId: string,
    results: readonly StoredResult[],
    at: { now: Date; limits: ResultLimits },
  ): Promise<'done' | 'missing'>;
}
