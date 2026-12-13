import type { ReviewFile, StoredReview } from '../domain/review.js';

/** Keeps one review per project, versioned so a stale write can be refused. */
export interface ReviewStore {
  /** The project's review, or undefined when nobody has written one. */
  read(projectId: string): StoredReview | undefined;
  /** Stores `file` as version `expected + 1` if the stored version is still `expected`; false otherwise. */
  write(projectId: string, expected: number, file: ReviewFile, at: string): boolean;
}
