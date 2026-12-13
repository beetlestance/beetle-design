/** An upload not yet published, with the project it names or the product its manifest gives. */
export interface PendingUpload {
  id: string;
  state: 'open' | 'refused';
  project: string | null;
  /** The manifest's product name, known once the upload was sealed. */
  product: string | null;
}

/** Deletes a project and everything recorded for it. Implemented by the SQLite adapter. */
export interface ProjectRemoval {
  /** Every upload that has not become a revision. */
  pending(): PendingUpload[];
  /** In one transaction: deletes the project, its revisions and their files, its review, the
      uploads that published those revisions and the listed refused uploads; then the blob and
      image records nothing names any more. Answers those blobs' hashes, or undefined when there
      is no such project. */
  remove(projectId: string, refusedUploads: readonly string[]): { orphans: string[] } | undefined;
}
