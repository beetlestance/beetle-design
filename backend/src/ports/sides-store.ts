import type { SidesResponse } from '@beetle-design/contracts';

/** Which sides a project has (D3). Implemented by the SQLite and PostgreSQL adapters. */
export interface SidesStore {
  /** Undefined when there is no such project. */
  read(projectId: string): Promise<SidesResponse | undefined>;
}
