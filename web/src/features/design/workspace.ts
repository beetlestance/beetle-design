/* What every view of a design is given: the project, its versions, the version on screen. */
import type { DesignResponse } from '@beetle-design/contracts';
import type { Direction } from '../directions/data.js';
import type { Design, FileProblem } from './model.js';
import type { Coverage } from './useCoverage.js';
import type { Version } from './versions.js';

export interface Workspace {
  project: string;
  answer: DesignResponse;
  version: Version;
  /** The version the link names is not the head: it is read only and does not move. */
  older: boolean;
  /** The head has just moved. */
  updated: boolean;
  /** Undefined while the files are on their way, or when one is invalid. */
  design: Design | undefined;
  problems: FileProblem[] | undefined;
  /** The version's files could not be asked for. */
  failed: boolean;
  coverage: Coverage;
  /** Set when this is a direction of the design: the versions, comments and locks are its own. */
  direction?: Direction | undefined;
  /** In a direction: the version it started from, once read. */
  start?: Design | undefined;
}

/** A view that draws: its design has arrived and every file is valid. */
export type ReadyWorkspace = Workspace & { design: Design };
