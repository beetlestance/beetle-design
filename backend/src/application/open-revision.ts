import type { ImageRecord } from '../domain/upload.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { RevisionInfo } from '../domain/project.js';
import { manifestPath } from '../domain/limits.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { ProjectStore } from '../ports/project-store.js';

export interface RevisionView {
  project: { id: string; name: string };
  revision: RevisionInfo;
  /** The bundle's manifest as it was checked at seal. */
  manifest: unknown;
  /** Bundle path → SHA-256, so the viewer can ask for each file by hash. */
  files: Record<string, string>;
  /** SHA-256 → decoded size and thumbnail. */
  images: Record<string, Omit<ImageRecord, 'sha256'>>;
}

/** Everything the viewer needs to open one revision, or `latest` for the newest. */
export async function openRevision(
  store: ProjectStore,
  blobs: BlobStore,
  projectId: string,
  revisionId: string,
): Promise<Outcome<RevisionView>> {
  const detail = await store.revision(projectId, revisionId);
  if (!detail) return fail(404, 'revision_not_found', 'No such project or revision.');
  const manifest: unknown = JSON.parse(new TextDecoder().decode(await blobs.read(detail.manifestSha256)));
  const files = Object.fromEntries(detail.files.filter((f) => f.path !== manifestPath).map((f) => [f.path, f.sha256]));
  const images: RevisionView['images'] = {};
  for (const [sha, image] of await store.images(Object.values(files)))
    images[sha] = { width: image.width, height: image.height, thumbnail: image.thumbnail };
  return { ok: true, value: { project: detail.project, revision: detail.revision, manifest, files, images } };
}
