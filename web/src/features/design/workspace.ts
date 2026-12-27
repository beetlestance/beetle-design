/* What every view of a design is given: the project, its versions, the version on screen. */
import type { DesignResponse } from '@beetle-design/contracts';
import type { Direction } from '../directions/data.js';
import type { Design, FileProblem } from './model.js';
import type { CoverageSource } from './useCoverage.js';
import type { Version } from './versions.js';

export interface Workspace {
  project: string;
  answer: DesignResponse;
  version: Version;
  /** The link names a version that is neither the head nor the newest named one: it is read only. */
  older: boolean;
  /** The version followed has just moved. */
  updated: boolean;
  /** Undefined while the files are on their way, or when one is invalid. */
  design: Design | undefined;
  problems: FileProblem[] | undefined;
  /** The version's files could not be asked for. */
  failed: boolean;
  coverage: CoverageSource;
  /** Set when this is a variant of the design (a direction): the versions, comments and locks are
      its own. */
  direction?: Direction | undefined;
}

/** A view that draws: its design has arrived and every file is valid. */
export type ReadyWorkspace = Workspace & { design: Design };
