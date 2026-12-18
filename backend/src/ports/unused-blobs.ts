/** A blob record the unused-files sweep deleted, with the size it recorded. */
export interface DroppedBlob {
  sha256: string;
  size: number;
}

/** The records the unused-files sweep reads and deletes. "Named" is the removals' rule
    (`adapters/sqlite/orphans.ts`); times are ISO 8601. */
export interface UnusedBlobRecords {
  /** Hashes of blob records created before `before` that nothing names, in hash order after
      `after` (exclusive), at most `page`. Reads only: `drop` checks again. */
  candidates(before: string, after: string, page: number): Promise<string[]>;
  /** In one transaction: when the blob is still recorded, created before `before` and named by
      nothing, deletes its record with its image record and that image's thumbnail if nothing else
      names it. Answers the deleted records, to delete from storage. */
  drop(sha256: string, before: string): Promise<DroppedBlob[]>;
  /** The ids among these whose upload is open. */
  open(uploadIds: readonly string[]): Promise<Set<string>>;
}
