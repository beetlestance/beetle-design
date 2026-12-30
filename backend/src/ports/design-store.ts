/** One version of a design: a checkpoint, or a named version (v1, v2, ...) with its intent. */
import type { LargestText } from '../domain/project.js';
export interface DesignVersion {
  id: string;
  /** The checkpoint number within the design, from 1. */
  seq: number;
  name: string | null;
  message: string | null;
  createdAt: string;
  /** Who made it: `installation`, `local`, `user:<id>` or `agent:<name>`. */
  by: string;
}

/** A file of a version: its path and the blob holding its bytes. */
export interface DesignFileRef {
  path: string;
  sha256: string;
}

/** A version to store. Its files' blobs are already in the blob store; the store records them. */
export interface NewDesignVersion {
  id: string;
  /** A named version takes the next name (v1, v2, ...); a checkpoint has none. */
  named: boolean;
  message: string | null;
  by: string;
  at: string;
  files: (DesignFileRef & { size: number })[];
}

/** The project a design is made in; a null organisation is the oldest. */
export interface NewDesignProject {
  id: string;
  name: string;
  organisation: string | null;
}

/** Designs' internal versions (decision 008): each version lists every path with its blob hash.
    Implemented by the SQLite and PostgreSQL adapters. */
export interface DesignStore {
  /** The design's id and name; undefined when the project is unknown or not a design. */
  design(projectId: string): Promise<{ id: string; name: string } | undefined>;
  /** The project's largest text setting. */
  largestText(projectId: string): Promise<LargestText>;
  /** Up to `limit` versions, newest first, and how many the design has. */
  versions(projectId: string, limit: number): Promise<{ versions: DesignVersion[]; total: number }>;
  /** A version by id, or the newest with `head`, with its files sorted by path. */
  version(projectId: string, versionId: string): Promise<(DesignVersion & { files: DesignFileRef[] }) | undefined>;
  namedCount(projectId: string): Promise<number>;
  /** Every named version, oldest first. */
  named(projectId: string): Promise<{ id: string; seq: number; name: string }[]>;
  /** Creates a design with its first version: as a new project, or inside an existing one that
      holds only screenshots, which keeps its name. `taken` when the project has a design already;
      `elsewhere` when it is in another organisation than named, or that organisation is gone. */
  create(project: NewDesignProject, version: NewDesignVersion): Promise<'created' | 'taken' | 'elsewhere'>;
  /** Adds a version after `base`, which must be the head; `stale` when it is not. */
  append(projectId: string, base: string, version: NewDesignVersion): Promise<'appended' | 'stale' | 'missing'>;
  /** Names the head checkpoint `base` as the next named version with its message. `stale` when
      `base` is not the head, `named` when it has a name already. */
  name(projectId: string, base: string, message: string): Promise<'done' | 'stale' | 'named' | 'missing'>;
}
