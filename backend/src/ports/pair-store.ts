import type { SidesResponse } from '@beetle-design/contracts';

export type Pair = SidesResponse['pairs'][number];

/** Which sides a project has, and the pairs an Admin corrected (D3). Implemented by the SQLite and
    PostgreSQL adapters. */
export interface PairStore {
  /** Undefined when there is no such project. */
  sides(projectId: string): Promise<SidesResponse | undefined>;
  /** Sets one pair, replacing any; `missing` when the project has no design, `full` at `limit`. */
  set(projectId: string, pair: Pair, by: string, at: string, limit: number): Promise<'done' | 'full' | 'missing'>;
  /** Back to pairing by id. */
  clear(projectId: string, kind: Pair['kind'], implementation: string): Promise<void>;
}
