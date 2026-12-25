import { useQuery } from '@tanstack/react-query';
import { checkRevisionResponse } from '@beetle-design/contracts';
import { getJson } from '../../app/api.js';
import type { ReviewModel } from './model.js';

/** The short form of a revision id, shown while its label loads or when it is unknown. */
export const shortId = (id: string) => id.slice(0, 8);

const isRevisionId = (value: string) => /^[0-9a-f]{32}$/.test(value);

/** What the review needs of a revision it names: its label, and each shot's SHA-256 in it once known. */
export interface RevisionInfo {
  label: string;
  /** When its pictures were cleared, if they were. */
  cleared?: string | undefined;
  /** A shot's SHA-256 in that revision (undefined when it has no such shot); absent until the revision is known. */
  sha256Of?: (shotId: string) => string | undefined;
}

/** Shot id → SHA-256 from a manifest that passed its check at seal. */
function shotHashes(manifest: unknown): Map<string, string> {
  const shots = (manifest as { shots?: unknown } | null)?.shots;
  const hashes = new Map<string, string>();
  for (const shot of Array.isArray(shots) ? (shots as unknown[]) : []) {
    const { id, sha256 } = (shot ?? {}) as { id?: unknown; sha256?: unknown };
    if (typeof id === 'string' && typeof sha256 === 'string') hashes.set(id, sha256);
  }
  return hashes;
}

/** A revision the review names by id. The revision on screen answers at once; another is asked of the
    installation once. One it does not know shows its short id, and text that is no id (a resolution
    label no revision had when it was stored) shows as written. */
export function useRevisionInfo(model: ReviewModel, id: string): RevisionInfo {
  const here = id === model.revision.id;
  const other = useQuery({
    queryKey: ['revision-info', model.project.id, id],
    queryFn: () =>
      getJson(
        `/projects/${encodeURIComponent(model.project.id)}/revisions/${encodeURIComponent(id)}`,
        checkRevisionResponse,
      ).then(({ revision, manifest }) => ({
        label: revision.label,
        cleared: revision.cleared,
        shots: shotHashes(manifest),
      })),
    enabled: !here && isRevisionId(id),
    staleTime: Infinity,
    retry: false,
  });
  if (here) {
    const { label, cleared } = model.revision;
    return { label, cleared, sha256Of: (shot) => model.shotById(shot)?.sha256 };
  }
  if (other.data) {
    const { label, cleared, shots } = other.data;
    return { label, cleared, sha256Of: (shot) => shots.get(shot) };
  }
  return { label: isRevisionId(id) ? shortId(id) : id };
}

/** The bundle's label for a revision the review names by id. */
export const useRevisionLabel = (model: ReviewModel, id: string): string => useRevisionInfo(model, id).label;
