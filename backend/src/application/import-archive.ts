/* Import a .zip (decision 020): one at a time, the body is staged, unpacked and converted to a
   bundle, which then takes the push path (start, chunks, seal) like any upload. */
import { fail, type Outcome, type UploadStatus } from '../domain/upload.js';
import type { ConvertedBundle, Importer, ImportFormat } from '../ports/importer.js';
import type { UploadDeps } from './deps.js';
import { startBundle } from './install-bundle.js';

export interface ImportDeps extends UploadDeps {
  importer: Importer;
  /** True while an import is being received, unpacked or sent; a second one is refused. */
  importing: { busy: boolean };
}

export interface ImportRequest {
  format: ImportFormat;
  project?: string;
  revision?: string;
  boards?: string;
  dryRun: boolean;
}

export interface ImportResult {
  dryRun: boolean;
  /** The upload that carries the import; absent on a dry run. */
  upload?: Pick<UploadStatus, 'id' | 'state'>;
  archive: { size: number; sha256: string };
  bundle: {
    product: { name: string; revision: string };
    cases: number;
    shots: number;
    boards: number;
    files: number;
    bytes: number;
  };
  notes: string[];
}

/** `import-20261216T101305Z`: the time the import arrived, in UTC, since the server has no Git. */
export const defaultLabel = (now: Date) =>
  `import-${now
    .toISOString()
    .replace(/\.\d+Z$/, 'Z')
    .replace(/[-:]/g, '')}`;

/** Options that do not fit the format, refused before any byte is read. */
export function requestProblem(request: ImportRequest): string | undefined {
  if (request.format === 'bundle' && request.revision !== undefined)
    return 'A bundle names its revision in manifest.json; leave out revision.';
  if (request.format !== 'beetle-lab' && request.boards !== undefined) return 'Only a beetle-lab import takes boards.';
  return undefined;
}

function report(converted: ConvertedBundle, archive: ImportResult['archive'], upload?: UploadStatus): ImportResult {
  const { product, counts, files, notes } = converted;
  const bytes = files.reduce((sum, f) => sum + f.size, 0);
  return {
    dryRun: upload === undefined,
    ...(upload ? { upload: { id: upload.id, state: upload.state } } : {}),
    archive,
    bundle: { product, ...counts, files: files.length, bytes },
    notes: notes.slice(0, 50).map((note) => (note.length > 2000 ? `${note.slice(0, 1999)}…` : note)),
  };
}

/** Sends the converted bundle through the upload path. A refusal after the upload started leaves
    it refused with the reason, under Uploads on Home, never open. */
async function publish(deps: ImportDeps, converted: ConvertedBundle, project: string | undefined) {
  const { uploadId, outcome } = await startBundle(deps, converted.files, project);
  if (!outcome.ok && uploadId && deps.uploads.get(uploadId)?.state === 'open')
    deps.uploads.refuse(uploadId, outcome.failure.message);
  return outcome;
}

async function run(
  deps: ImportDeps,
  body: AsyncIterable<Uint8Array>,
  request: ImportRequest,
): Promise<Outcome<ImportResult>> {
  const workspace = await deps.importer.open();
  try {
    const archive = await workspace.receive(body);
    if (!archive.ok) return archive;
    const revision = request.revision ?? defaultLabel(deps.runtime.now());
    const converted = await workspace.convert({
      format: request.format,
      revision,
      ...(request.boards === undefined ? {} : { boards: request.boards }),
    });
    if (!converted.ok) return converted;
    if (request.dryRun) return { ok: true, value: report(converted.value, archive.value) };
    const sealed = await publish(deps, converted.value, request.project);
    if (!sealed.ok) return sealed;
    return { ok: true, value: report(converted.value, archive.value, sealed.value) };
  } finally {
    await workspace.remove();
  }
}

/** Imports one archive; a second import while one is unpacking is refused with `import_busy`. */
export async function importArchive(
  deps: ImportDeps,
  body: AsyncIterable<Uint8Array>,
  request: ImportRequest,
): Promise<Outcome<ImportResult>> {
  const problem = requestProblem(request);
  if (problem) return fail(400, 'invalid_request', problem);
  if (deps.importing.busy)
    return fail(409, 'import_busy', 'Another import is being unpacked; send this one again when it has finished.');
  deps.importing.busy = true;
  try {
    return await run(deps, body, request);
  } finally {
    deps.importing.busy = false;
  }
}
