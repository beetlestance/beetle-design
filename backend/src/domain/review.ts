/* The review file (review-file plan): one project's decisions and comments, exchanged as review.json. */
import type { ReviewFile } from '@beetle-design/contracts';

export type { ReviewFile };
export type ReviewCase = ReviewFile['cases'][string];
export type ReviewComment = ReviewCase['comments'][number];
export type Resolution = NonNullable<ReviewComment['resolution']>;
export type Status = ReviewComment['status'];

/**
 * Who writes. The role comes from the credential: a browser session is the reviewer, the push
 * token an agent. The name is the actor stored on what it writes (decision 022): the session's
 * account (`user:<id>`, or `local`), or `token:push`. The reviewer adds comments, decides and
 * resolves or reopens; an agent only marks open or reopened comments fixed (review-file plan).
 */
export interface Actor {
  role: 'reviewer' | 'agent';
  name: string;
}

export const reviewer = (account: string): Actor => ({ role: 'reviewer', name: account });
export const pushTokenAgent: Actor = { role: 'agent', name: 'token:push' };

/** Viewer plan, Limits: the review file. Comments are also capped at 4,000 characters by the schema. */
export const reviewLimits = { bytes: 8 * 1024 * 1024, comments: 50_000 } as const;

/** A stored review and its version; version 0 is a review nobody has written yet. */
export interface StoredReview {
  version: number;
  file: ReviewFile;
}

export const emptyReview = (product: string): ReviewFile => ({ version: 2, product, cases: {} });

export const commentCount = (file: ReviewFile): number =>
  Object.values(file.cases).reduce((sum, c) => sum + c.comments.length, 0);

/** The status changes each role may make; anything else is refused. */
export const transitions: Record<Actor['role'], readonly `${Status}>${Status}`[]> = {
  reviewer: ['fixed>resolved', 'fixed>reopened'],
  agent: ['open>fixed', 'reopened>fixed'],
};

/** The ETag of a stored version, and the version an `If-Match` value names (undefined if none). */
export const etagOf = (version: number): string => `"v${version}"`;

export function versionFromIfMatch(header: string | undefined): number | undefined {
  const match = /^"v(0|[1-9][0-9]{0,14})"$/.exec(header?.trim() ?? '');
  return match ? Number(match[1]) : undefined;
}
