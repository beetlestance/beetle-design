/* Import a .zip (decision 020): one at a time, the body is staged, unpacked and converted to a
   bundle, which then takes the push path (start, chunks, seal) like any upload. A dry run with
   keep=true is kept (staged-imports.ts) and published later by id. */
import { fail, type Outcome, type UploadStatus } from '../domain/upload.js';
import type { ConvertedBundle, Importer, ImportFormat, ImportWorkspace } from '../ports/importer.js';
import type { UploadDeps } from './deps.js';
import { builtFrom } from './built-from.js';
import { startBundle, type Destination } from './install-bundle.js';
import type { StagedImports } from './staged-imports.js';

export interface ImportDeps extends UploadDeps {
  importer: Importer;
  /** True while an import is being received, unpacked or sent; a second one is refused. */
  importing: { busy: boolean };
  /** Dry runs kept for a later publish (keep=true). */
  staged: StagedImports;
}

export interface ImportRequest {
  format: ImportFormat;
  project?: string;
  /** The design's named version it was built from, by name or id; needs `project`. */
  design?: string;
  revision?: string;
  dryRun: boolean;
  /** With dryRun: keep the unpacked archive so it can be published by id, once, within 15 minutes. */
  keep?: boolean;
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
  /** A kept dry run: publish it with POST /api/v1/imports/staged/{id} before expiresAt. */
  staged?: { id: string; expiresAt: string };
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
  if (request.keep && !request.dryRun)
    return 'keep=true needs dryRun=true: a kept check is published later with POST /api/v1/imports/staged/{id}.';
  return undefined;
}

type Archive = ImportResult['archive'];

const toOf = ({ project, design }: ImportRequest): Destination => ({
  ...(project !== undefined && { project }),
  ...(design !== undefined && { design }),
});

function report(converted: ConvertedBundle, archive: Archive, upload?: UploadStatus): ImportResult {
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
async function publish(deps: ImportDeps, converted: ConvertedBundle, to: Destination) {
  const { uploadId, outcome } = await startBundle(deps, converted.files, to);
  if (!outcome.ok && uploadId && (await deps.uploads.get(uploadId))?.state === 'open')
    await deps.uploads.refuse(uploadId, outcome.failure.message);
  return outcome;
}

/** Keeps a checked workspace for a later publish; answers the dry run's report with its id. */
async function keep(
  deps: ImportDeps,
  workspace: ImportWorkspace,
  converted: ConvertedBundle,
  archive: Archive,
  to: Destination,
): Promise<ImportResult> {
  const staged = await deps.staged.keep(
    deps.runtime.newId(),
    { workspace, converted, archive, to },
    deps.runtime.now(),
  );
  return { ...report(converted, archive), staged };
}

async function run(
  deps: ImportDeps,
  body: AsyncIterable<Uint8Array>,
  request: ImportRequest,
): Promise<Outcome<ImportResult>> {
  const workspace = await deps.importer.open();
  let kept = false;
  try {
    const archive = await workspace.receive(body);
    if (!archive.ok) return archive;
    const revision = request.revision ?? defaultLabel(deps.runtime.now());
    const converted = await workspace.convert({
      format: request.format,
      revision,
      ...(request.project ? { project: request.project } : {}),
    });
    if (!converted.ok) return converted;
    if (request.dryRun && request.keep) {
      kept = true;
      return { ok: true, value: await keep(deps, workspace, converted.value, archive.value, toOf(request)) };
    }
    if (request.dryRun) return { ok: true, value: report(converted.value, archive.value) };
    const sealed = await publish(deps, converted.value, toOf(request));
    if (!sealed.ok) return sealed;
    return { ok: true, value: report(converted.value, archive.value, sealed.value) };
  } finally {
    if (!kept) await workspace.remove();
  }
}

const busy = () =>
  fail(409, 'import_busy', 'Another import is being unpacked; send this one again when it has finished.');

/** Imports one archive; a second import while one is unpacking is refused with `import_busy`. */
export async function importArchive(
  deps: ImportDeps,
  body: AsyncIterable<Uint8Array>,
  request: ImportRequest,
): Promise<Outcome<ImportResult>> {
  const problem = requestProblem(request);
  if (problem) return fail(400, 'invalid_request', problem);
  // Before the archive is received, which may take minutes.
  const design = await builtFrom(deps.designs, request);
  if (!design.ok) return design;
  if (deps.importing.busy) return busy();
  deps.importing.busy = true;
  try {
    return await run(deps, body, request);
  } finally {
    deps.importing.busy = false;
  }
}

/** Publishes a kept dry run once, without the archive: 404 unknown, 410 expired or used, 409
    while another import runs. The check is used up as soon as publishing starts. */
export async function publishStaged(deps: ImportDeps, id: string): Promise<Outcome<ImportResult>> {
  const found = await deps.staged.find(id, deps.runtime.now());
  if (!found.ok) return found;
  if (deps.importing.busy) return busy();
  deps.importing.busy = true;
  deps.staged.take(id);
  const { workspace, converted, archive, to } = found.value;
  try {
    const sealed = await publish(deps, converted, to);
    if (!sealed.ok) return sealed;
    return { ok: true, value: report(converted, archive, sealed.value) };
  } finally {
    await workspace.remove();
    deps.importing.busy = false;
  }
}
