/* One screen's run, as it goes and as it is remembered. */
import type { Finding, Held, RunState } from './findings.js';
import type { Use } from './rounds.js';

export interface Run {
  state: Exclude<RunState, 'none'>;
  fields: number;
  done: number;
  findings: Finding[];
  held: Held[];
  unseen: string[];
  unknown: string[];
  worst: Partial<Record<string, Use[]>>;
  reason: string | null;
  /** The browser that found it; left out, this one. */
  browser?: string;
}
