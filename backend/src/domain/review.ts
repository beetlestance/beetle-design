/* The review file (review-file plan): one project's decisions and comments, exchanged as review.json. */
import type { ReviewFile } from '@beetle-design/contracts';

export type { ReviewFile };
export type ReviewCase = ReviewFile['cases'][string];
export type ReviewComment = ReviewCase['comments'][number];
export type Resolution = NonNullable<ReviewComment['resolution']>;
export type Status = ReviewComment['status'];

/**
 * Who writes. The name is the actor stored on what it writes (decision 022): a session's account
 * (`user:<id>`, or `local`), or `token:<id>`. Every writer adds comments, decides and resolves or
 * reopens; a token whose person may upload and edit there may also mark open or reopened comments
 * fixed (review-file plan).
 */
export interface Actor {
  name: string;
  /** Whether it may mark comments fixed. */
  fixes: boolean;
  /** Whether it may resolve open comments others wrote: a signed-in Admin of the project, never a token. */
  settles: boolean;
}

export const reviewer = (account: string, settles = false): Actor => ({ name: account, fixes: false, settles });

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

type Move = `${Status}>${Status}`;

const judging: readonly Move[] = ['fixed>resolved', 'fixed>reopened'];
const fixing: readonly Move[] = ['open>fixed', 'reopened>fixed'];

/** The status changes this writer may make; anything else is refused. */
export const transitions = (actor: Actor): readonly Move[] => (actor.fixes ? [...judging, ...fixing] : judging);

/** The ETag of a stored version, and the version an `If-Match` value names (undefined if none). */
export const etagOf = (version: number): string => `"v${version}"`;

export function versionFromIfMatch(header: string | undefined): number | undefined {
  const match = /^"v(0|[1-9][0-9]{0,14})"$/.exec(header?.trim() ?? '');
  return match ? Number(match[1]) : undefined;
}
