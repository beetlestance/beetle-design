/* What a review points at: revisions of the project by id, and each case's shots in them. The
   installation reads them from the named revision's manifest, so a client cannot claim hashes
   another revision does not have. */
import type { ReviewCase, ReviewFile } from './review.js';

/** A revision of the project, oldest first in lists. */
export interface RevisionRef {
  id: string;
  label: string;
  createdAt: string;
}

/** Shot id → SHA-256 for one case in one revision. */
export type CaseShots = ReadonlyMap<string, string>;
/** Case id → its shots, for one revision. */
export type RevisionShots = ReadonlyMap<string, CaseShots>;

/** The revisions a write may point at, already read from their manifests. */
export interface Anchors {
  /** The revision the request was made through (the URL's, `latest` resolved). */
  current: string;
  /** A revision of this project by id; undefined when the project has no such revision. */
  shots(revisionId: string): RevisionShots | undefined;
  /** The revision a resolution names, by id or by label (the newest with it); undefined when none. */
  revisionNamed(name: string): string | undefined;
  /** The cases whose approval does not hold at `current` for how it looks there. */
  lapsed?: ReadonlySet<string>;
}

/** A revision of the project by its id, else the newest with that label (`revisions` is oldest first). */
export function revisionByName(revisions: readonly RevisionRef[], name: string): string | undefined {
  const byId = revisions.find((r) => r.id === name);
  if (byId) return byId.id;
  return revisions.findLast((r) => r.label === name)?.id;
}

export type DecidedOn = NonNullable<ReviewCase['decidedOn']>;

/** At most this many revisions are read for one write. */
export const maxNamedRevisions = 20;

interface ManifestShot {
  id: string;
  case: string;
  sha256: string;
}

const isShot = (value: unknown): value is ManifestShot => {
  if (typeof value !== 'object' || value === null) return false;
  const shot = value as Record<string, unknown>;
  return typeof shot.id === 'string' && typeof shot.case === 'string' && typeof shot.sha256 === 'string';
};

/** Each case's shots in a manifest that passed its check at seal. */
export function shotsByCase(manifest: unknown): RevisionShots {
  const shots = (manifest as { shots?: unknown } | null)?.shots;
  const byCase = new Map<string, Map<string, string>>();
  for (const shot of Array.isArray(shots) ? shots : []) {
    if (!isShot(shot)) continue;
    const own = byCase.get(shot.case) ?? new Map<string, string>();
    own.set(shot.id, shot.sha256);
    byCase.set(shot.case, own);
  }
  return byCase;
}

const noShots: CaseShots = new Map();

/** The case's shots in a revision as decidedOn records them. */
export const decidedOn = (revision: string, byCase: RevisionShots, caseId: string): DecidedOn => ({
  revision,
  shots: Object.fromEntries(byCase.get(caseId) ?? noShots),
});

export function sameShots(a: Readonly<Record<string, string>> = {}, b: Readonly<Record<string, string>> = {}): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && a[k] === b[k]);
}

/**
 * The revisions merging `sent` over `stored` may need: those new comments name, those decidedOn
 * names, and `current` when a case's decision changes without naming one. A superset is fine.
 */
export function namedRevisions(stored: ReviewFile, sent: ReviewFile, current: string): Set<string> {
  const known = new Set(Object.values(stored.cases).flatMap((c) => c.comments.map((comment) => comment.id)));
  const named = new Set<string>();
  for (const [caseId, entry] of Object.entries(sent.cases)) {
    for (const comment of entry.comments) if (!known.has(comment.id)) named.add(comment.revision);
    if (entry.decidedOn) named.add(entry.decidedOn.revision);
    const before = Object.hasOwn(stored.cases, caseId) ? stored.cases[caseId]?.decision : undefined;
    if (entry.decision !== before || (entry.decision && !entry.decidedAt)) named.add(current);
  }
  return named;
}
