import { checkBundleManifest, type BundleManifest } from '@beetle-design/contracts';
import { manifestProblem, projectIdFrom, summarize, type FileEntry } from '../domain/bundle.js';
import { limits, manifestPath } from '../domain/limits.js';
import { pngHeadBytes, pngSize } from '../domain/png.js';
import type { RevisionInfo } from '../domain/project.js';
import { fail, type Outcome, type Upload } from '../domain/upload.js';
import type { UploadDeps } from './deps.js';

export interface Sealed {
  project: { id: string; name: string };
  revision: RevisionInfo;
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

async function imageProblem(deps: UploadDeps, manifest: BundleManifest, files: readonly FileEntry[]) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  const images = [
    ...manifest.shots.map((s) => ({
      file: s.file,
      width: s.width as number | undefined,
      height: s.height as number | undefined,
    })),
    ...manifest.boards.map((b) => ({ file: b.file, width: undefined, height: undefined })),
  ];
  for (const image of images) {
    const size = pngSize(await deps.blobs.head(byPath.get(image.file)?.sha256 ?? '', pngHeadBytes));
    if (!size) return `${image.file} is not a PNG.`;
    if (size.width > limits.imageSide || size.height > limits.imageSide)
      return `${image.file} is ${size.width} × ${size.height} px; the limit is ${limits.imageSide} px per side.`;
    if (image.width !== undefined && (size.width !== image.width || size.height !== image.height))
      return `${image.file} is ${size.width} × ${size.height} px; the manifest says ${image.width} × ${image.height}.`;
  }
  return undefined;
}

async function verify(deps: UploadDeps, upload: Upload): Promise<Outcome<BundleManifest>> {
  const missing = upload.files.filter((f) => !deps.uploads.knownBlobs([f.sha256]).has(f.sha256));
  if (missing.length)
    return fail(409, 'upload_incomplete', `${missing.length} files have not been sent, first ${missing[0]?.path}.`);
  const manifest = await readManifest(deps, upload.files.find((f) => f.path === manifestPath) as FileEntry);
  if (!manifest.ok) return manifest;
  const problem =
    manifestProblem(manifest.value, upload.files) ?? (await imageProblem(deps, manifest.value, upload.files));
  return problem ? fail(422, 'bundle_refused', problem) : manifest;
}

/** Checks the whole bundle and publishes it as a revision, or refuses all of it with the reason. */
export async function sealUpload(deps: UploadDeps, uploadId: string): Promise<Outcome<Sealed>> {
  const upload = deps.uploads.get(uploadId);
  if (!upload) return fail(404, 'upload_not_found', 'No such upload; start a new one.');
  if (upload.state !== 'open') return fail(409, 'upload_closed', `This upload is ${upload.state}; start a new one.`);
  const verified = await verify(deps, upload);
  if (!verified.ok) {
    if (verified.failure.error === 'bundle_refused') deps.uploads.refuse(upload.id, verified.failure.message);
    return verified;
  }
  const manifest = verified.value;
  const project = { id: upload.project ?? projectIdFrom(manifest.product.name), name: manifest.product.name };
  const revision = deps.uploads.publish({
    uploadId: upload.id,
    projectId: project.id,
    projectName: project.name,
    revisionId: deps.runtime.newId(),
    label: manifest.product.revision,
    manifestSha256: (upload.files.find((f) => f.path === manifestPath) as FileEntry).sha256,
    summary: summarize(manifest),
    files: upload.files,
    createdAt: deps.runtime.now().toISOString(),
  });
  await deps.blobs.discard(upload.id);
  return { ok: true, value: { project, revision } };
}
