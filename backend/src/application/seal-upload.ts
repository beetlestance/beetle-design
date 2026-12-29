import { checkBundleManifest, type BundleManifest } from '@beetle-design/contracts';
import {
  evidenceFiles,
  imageFiles,
  manifestProblem,
  projectIdFrom,
  summarize,
  type FileEntry,
} from '../domain/bundle.js';
import { limits, manifestPath } from '../domain/limits.js';
import { pngHeadBytes, pngSize } from '../domain/png.js';
import { fail, type ImageRecord, type Outcome, type Upload, type UploadStatus } from '../domain/upload.js';
import type { StoredOutcome } from '../ports/upload-store.js';
import { blobLock } from './blob-lock.js';
import type { SealJob, UploadDeps } from './deps.js';
import { inParallel } from './in-parallel.js';
import { mayPublish, type Publisher } from './publisher.js';

interface Image {
  sha256: string;
  file: string;
}

async function readManifest(deps: UploadDeps, file: FileEntry): Promise<Outcome<BundleManifest>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await deps.blobs.read(file.sha256)));
  } catch {
    return fail(422, 'bundle_refused', `${manifestPath} is not valid UTF-8 JSON.`);
  }
  const checked = checkBundleManifest(parsed);
  if (checked.ok) return { ok: true, value: checked.value };
  return fail(422, 'bundle_refused', `${manifestPath} breaks the schema: ${checked.errors.slice(0, 5).join('; ')}`);
}

/** Header checks, quick enough to answer the seal request: format, size limit, manifest size. */
async function headerProblem(deps: UploadDeps, manifest: BundleManifest, files: readonly FileEntry[]) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  const images = [
    ...manifest.shots.map((s) => ({
      file: s.file,
      width: s.width as number | undefined,
      height: s.height as number | undefined,
    })),
    ...[...manifest.boards.map((b) => b.file), ...evidenceFiles(manifest)].map((file) => ({
      file,
      width: undefined,
      height: undefined,
    })),
  ];
  const heads = await inParallel(images, async (image) => ({
    ...image,
    size: pngSize(await deps.blobs.head(byPath.get(image.file)?.sha256 ?? '', pngHeadBytes)),
  }));
  for (const image of heads) {
    const { size } = image;
    if (!size) return `${image.file} is not a PNG.`;
    if (size.width > limits.imageSide || size.height > limits.imageSide)
      return `${image.file} is ${size.width} × ${size.height} px; the limit is ${limits.imageSide} px per side.`;
    if (image.width !== undefined && (size.width !== image.width || size.height !== image.height))
      return `${image.file} is ${size.width} × ${size.height} px; the manifest says ${image.width} × ${image.height}.`;
  }
  return undefined;
}

async function verify(deps: UploadDeps, upload: Upload): Promise<Outcome<BundleManifest>> {
  const known = await deps.uploads.knownBlobs(upload.files.map((f) => f.sha256));
  const missing = upload.files.filter((f) => !known.has(f.sha256));
  if (missing.length)
    return fail(409, 'upload_incomplete', `${missing.length} files have not been sent, first ${missing[0]?.path}.`);
  const manifest = await readManifest(deps, upload.files.find((f) => f.path === manifestPath) as FileEntry);
  if (!manifest.ok) return manifest;
  const { name, revision } = manifest.value.product;
  await deps.uploads.describe(upload.id, { name, revision });
  const problem =
    manifestProblem(manifest.value, upload.files) ?? (await headerProblem(deps, manifest.value, upload.files));
  return problem ? fail(422, 'bundle_refused', problem) : manifest;
}

/** Every shot, board and evidence image, once per SHA-256. */
function imagesOf(manifest: BundleManifest, files: readonly FileEntry[]): Image[] {
  const byPath = new Map(files.map((f) => [f.path, f.sha256]));
  const unique = new Map<string, Image>();
  for (const file of imageFiles(manifest)) {
    const sha256 = byPath.get(file) as string;
    if (!unique.has(sha256)) unique.set(sha256, { sha256, file });
  }
  return [...unique.values()];
}

/** Decodes one image and stores its thumbnail; a decoder error is the image's problem. */
async function decodeOne(deps: UploadDeps, image: Image): Promise<string | undefined> {
  let decoded;
  try {
    decoded = await deps.images.decode(await deps.blobs.read(image.sha256));
  } catch (error) {
    return `${image.file} could not be decoded: ${(error as Error).message}.`;
  }
  const { thumbnail } = decoded;
  const record: ImageRecord = {
    sha256: image.sha256,
    width: decoded.width,
    height: decoded.height,
    thumbnail: {
      sha256: (await deps.blobs.put(thumbnail.bytes)).sha256,
      width: thumbnail.width,
      height: thumbnail.height,
    },
  };
  // Checked again and recorded under the thumbnail's lock, so the unused-files sweep cannot delete
  // a file it found without a record between storing and recording.
  await blobLock(record.thumbnail.sha256, async () => {
    await deps.blobs.put(thumbnail.bytes);
    await deps.uploads.recordImage(record, thumbnail.bytes.length, deps.runtime.now().toISOString());
  });
  return undefined;
}

const notPublished = {
  elsewhere: 'This project is not in this organisation. Open the organisation it is in and upload again.',
  forbidden: 'Your access changed while this upload was checked, so it was not published.',
};

/** Decodes the images not seen before, then publishes the revision in one transaction, which also
    checks the upload is still open: one expired or refused meanwhile is not published. */
async function check(deps: UploadDeps, upload: Upload, manifest: BundleManifest, images: Image[], job: SealJob) {
  const known = await deps.uploads.images(images.map((i) => i.sha256));
  for (const image of images) {
    const problem = known.has(image.sha256) ? undefined : await decodeOne(deps, image);
    if (problem) {
      await deps.uploads.refuse(upload.id, problem);
      return;
    }
    job.checked++;
  }
  const manifestFile = upload.files.find((f) => f.path === manifestPath) as FileEntry;
  const projectId = upload.project ?? projectIdFrom(manifest.product.name);
  const { by } = job;
  const revision = {
    uploadId: upload.id,
    projectId,
    projectName: manifest.product.name,
    revisionId: deps.runtime.newId(),
    label: manifest.product.revision,
    designVersion: upload.designVersion,
    organisation: upload.organisation,
    manifestSha256: manifestFile.sha256,
    summary: summarize(manifest),
    files: upload.files,
    createdAt: deps.runtime.now().toISOString(),
  };
  const destination = { project: projectId, organisation: upload.organisation };
  const published = await deps.uploads.publish(revision, by && ((state) => mayPublish(state, by, destination)));
  if (typeof published === 'string') {
    await deps.uploads.refuse(upload.id, notPublished[published]);
    return;
  }
  await deps.blobs.discard(upload.id);
  deps.published?.(projectId);
}

function start(deps: UploadDeps, upload: Upload, manifest: BundleManifest, by: Publisher | undefined): SealJob {
  const images = imagesOf(manifest, upload.files);
  const job: SealJob = { checked: 0, total: images.length, ...(by && { by }) };
  deps.jobs.set(upload.id, job);
  job.done = check(deps, upload, manifest, images, job).then(
    () => void deps.jobs.delete(upload.id),
    async (error: unknown) => {
      // Not the bundle's fault (a full disk, say): the upload stays open and can be sealed again,
      // and it can expire again once its mark is cleared.
      deps.runtime.report(`checking upload ${upload.id}`, error);
      job.failed = `Checking stopped inside the installation (${(error as Error).message}); seal again to retry.`;
      await deps.uploads
        .unmarkChecking(upload.id)
        .catch((cleared: unknown) => deps.runtime.report(`unmarking upload ${upload.id}`, cleared));
    },
  );
  return job;
}

const checking = (id: string, job: SealJob): UploadStatus => ({
  id,
  state: 'checking',
  images: { checked: job.checked, total: job.total },
});

/** Checks the bundle; quick problems refuse it at once, then images are decoded in the background. */
export async function sealUpload(deps: UploadDeps, uploadId: string, by?: Publisher): Promise<Outcome<UploadStatus>> {
  const running = deps.jobs.get(uploadId);
  if (running && !running.failed) return { ok: true, value: checking(uploadId, running) };
  const upload = await deps.uploads.get(uploadId);
  if (!upload) return fail(404, 'upload_not_found', 'No such upload; start a new one.');
  if (upload.state !== 'open') return fail(409, 'upload_closed', `This upload is ${upload.state}; start a new one.`);
  const verified = await verify(deps, upload);
  if (!verified.ok) {
    if (verified.failure.error === 'bundle_refused') await deps.uploads.refuse(upload.id, verified.failure.message);
    return verified;
  }
  // Marked in the database before checking starts: from here on, expiry leaves the upload open.
  if (!(await deps.uploads.markChecking(upload.id)))
    return fail(409, 'upload_closed', 'This upload is no longer open; start a new one.');
  return { ok: true, value: checking(uploadId, start(deps, upload, verified.value, by)) };
}

function fromStore(id: string, stored: StoredOutcome, failed: string | undefined): UploadStatus {
  const { state, reason, project, revision } = stored;
  if (state === 'open') return { id, state, ...(failed ? { reason: failed } : {}) };
  if (state === 'refused') return { id, state, reason: reason ?? 'Refused.' };
  return { id, state, ...(project && revision ? { project, revision } : {}) };
}

/** Where an upload stands: open, checking with a count, sealed with its revision, or refused with the reason. */
export async function uploadStatus(deps: UploadDeps, uploadId: string): Promise<Outcome<UploadStatus>> {
  const job = deps.jobs.get(uploadId);
  if (job && !job.failed) return { ok: true, value: checking(uploadId, job) };
  const stored = await deps.uploads.outcome(uploadId);
  if (!stored) return fail(404, 'upload_not_found', 'No such upload; start a new one.');
  return { ok: true, value: fromStore(uploadId, stored, job?.failed) };
}
