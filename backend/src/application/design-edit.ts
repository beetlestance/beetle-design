/* Agents' editing API for a design (D2 step 3): small reads (outline, one element, search, what
   changed) and edits by operation, all or none, as one checkpoint after the head they were
   written against. Screens an edit touches are locked to its holder (decision 006). */
import type { DesignCreateResponse, DesignFile, DesignOperationsResponse } from '@beetle-design/contracts';
import { applyOperations, screenOf, type DesignOperation } from '../domain/design-edit.js';
import { ensureIds, markupOf, MarkupError } from '../domain/design-html.js';
import { changes, outline, search } from '../domain/design-read.js';
import { describeProblem, designProblems, type DesignProblem, type DesignText } from '../domain/design.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignVersion } from '../ports/design-store.js';
import { createDesign, readDesignFiles, storeChecked, withoutFiles, type DesignDeps } from './design.js';
import type { DesignLocks, Holder, Lock } from './design-locks.js';

export interface EditDeps extends DesignDeps {
  locks: DesignLocks;
  random: () => number;
}

type Files = { version: DesignVersion; files: Map<string, string> };

async function filesOf(deps: DesignDeps, project: string, version: string): Promise<Outcome<Files>> {
  const read = await readDesignFiles(deps, project, version);
  if (!read.ok) return read;
  return {
    ok: true,
    value: { version: read.value.version, files: new Map(read.value.files.map((f) => [f.path, f.text])) },
  };
}

const refused = (status: number, error: string, message: string, problems: DesignProblem[]) => {
  const failure = fail(status, error, message);
  failure.failure.problems = problems.slice(0, 50).map((p) => ({ ...p, message: p.message.slice(0, 500) }));
  return failure;
};

export async function readOutline(deps: EditDeps, project: string, version: string) {
  const read = await filesOf(deps, project, version);
  if (!read.ok) return read;
  const editing = deps.locks.held(project, deps.runtime.now());
  return { ok: true as const, value: outline(read.value.version.id, read.value.files, editing) };
}

export async function readElement(deps: EditDeps, project: string, version: string, file: string, id: string) {
  const read = await filesOf(deps, project, version);
  if (!read.ok) return read;
  const text = read.value.files.get(file);
  if (text === undefined || !file.endsWith('.html')) return fail(404, 'element_not_found', `No markup file ${file}.`);
  try {
    return { ok: true as const, value: { version: read.value.version.id, file, id, ...markupOf(text, id) } };
  } catch (e) {
    if (e instanceof MarkupError) return fail(404, 'element_not_found', `${file} ${e.message}.`);
    throw e;
  }
}

export async function searchDesign(deps: EditDeps, project: string, version: string, query: string) {
  const read = await filesOf(deps, project, version);
  if (!read.ok) return read;
  return { ok: true as const, value: { version: read.value.version.id, ...search(read.value.files, query) } };
}

/** What `version` changed against `against`, by default the checkpoint before it. */
export async function readChanges(deps: EditDeps, project: string, version: string, against: string | undefined) {
  const to = await filesOf(deps, project, version);
  if (!to.ok) return to;
  let fromId = against;
  if (fromId === undefined) {
    const { versions } = await deps.designs.versions(project, 200);
    const seq = to.value.version.seq;
    const previous = versions.find((v) => v.seq === seq - 1);
    if (!previous && seq > 1)
      return fail(404, 'version_not_found', 'The version before is too old; name it with against.');
    fromId = previous?.id;
  }
  const from =
    fromId === undefined
      ? { ok: true as const, value: { version: to.value.version, files: new Map<string, string>() } }
      : await filesOf(deps, project, fromId);
  if (!from.ok) return from;
  return {
    ok: true as const,
    value: { from: from.value.version.id, to: to.value.version.id, ...changes(from.value.files, to.value.files) },
  };
}

const headMoved = (head: string) =>
  fail(
    409,
    'head_moved',
    `The design's head is ${head}; read what changed since your base and send the operations again.`,
  );

export interface Edit {
  project: string;
  base: string;
  operations: readonly DesignOperation[];
  message: string | undefined;
  holder: Holder;
}

/** Creates a design from an agent's or a person's files: a new project named as its design.json
    says, or the design of an existing screenshot project. Elements without a `data-id` get one. */
export async function addDesign(
  deps: EditDeps,
  project: string,
  { files, message, by }: { files: readonly DesignText[]; message: string | null; by: string },
): Promise<Outcome<DesignCreateResponse>> {
  // Checked before ids are given, which needs well-shaped markup.
  const problems = designProblems(files);
  if (problems.length)
    return refused(422, 'design_invalid', `Nothing was created: ${problems.map(describeProblem).join('; ')}`, problems);
  const identified = files.map(({ path, text }) => ({
    path,
    text: path.endsWith('.html') ? ensureIds(text, deps.random).text : text,
  }));
  const { name } = JSON.parse(files.find((f) => f.path === 'design.json')?.text ?? '{}') as DesignFile;
  const created = await createDesign(deps, { id: project, name, files: identified, message, by });
  if (!created.ok) return created;
  if (created.value === 'taken')
    return fail(409, 'design_exists', 'The project has a design already; edit it with operations.');
  const [design, { versions }] = await Promise.all([deps.designs.design(project), deps.designs.versions(project, 1)]);
  const version = versions[0];
  if (!design || !version) return fail(404, 'project_not_found', 'No such design.');
  return { ok: true, value: { project: design, version } };
}

const lockedBy = (lock: Lock) =>
  fail(423, 'screen_locked', `${lock.agent} is editing screen ${lock.screen} until ${lock.expiresAt}.`);

const screensOf = (touched: ReadonlySet<string>) => [...new Set([...touched].flatMap((p) => screenOf(p) ?? []))];

/** The refusal when another holder has a lock on a screen the edit touched. */
function lockedOut(deps: EditDeps, edit: Edit, touched: ReadonlySet<string>) {
  const now = deps.runtime.now();
  const other = screensOf(touched)
    .map((screen) => deps.locks.holder(edit.project, screen, now))
    .find((lock) => lock && (lock.by !== edit.holder.by || lock.agent !== edit.holder.agent));
  return other ? lockedBy(other) : undefined;
}

async function notStored(deps: EditDeps, project: string, why: 'stale' | 'missing') {
  if (why === 'missing') return fail(404, 'project_not_found', 'No such design.');
  return headMoved((await deps.designs.version(project, 'head'))?.id ?? 'unknown');
}

/** Applies the operations as one checkpoint, or refuses them all. */
export async function editDesign(deps: EditDeps, edit: Edit): Promise<Outcome<DesignOperationsResponse>> {
  const head = await filesOf(deps, edit.project, 'head');
  if (!head.ok) return head;
  if (head.value.version.id !== edit.base) return headMoved(head.value.version.id);
  const applied = applyOperations(head.value.files, edit.operations, deps.random);
  if (!applied.ok)
    return refused(
      422,
      'operation_refused',
      `Nothing was changed: ${applied.problems.map(describeProblem).join('; ')}`,
      applied.problems,
    );
  const { files, touched, inserted } = applied.edited;
  const texts = [...files].map(([path, text]) => ({ path, text }));
  const problems = designProblems(texts);
  if (problems.length)
    return refused(422, 'design_invalid', `Nothing was changed: ${problems.map(describeProblem).join('; ')}`, problems);
  // Checked and taken with no await between, so no other holder can slip in.
  const locked = lockedOut(deps, edit, touched);
  if (locked) return locked;
  const now = deps.runtime.now();
  for (const screen of screensOf(touched)) deps.locks.take(edit.project, screen, edit.holder, now);
  const stored = await storeChecked(deps, edit.project, edit.base, {
    files: texts,
    named: false,
    message: edit.message ?? null,
    by: edit.holder.by,
  });
  return typeof stored === 'string'
    ? notStored(deps, edit.project, stored)
    : { ok: true, value: { version: stored, inserted } };
}

/** Names the head checkpoint as the next named version. */
export async function nameVersion(deps: EditDeps, project: string, base: string, message: string) {
  const result = await deps.designs.name(project, base, message);
  if (result === 'missing') return fail(404, 'project_not_found', 'No such design.');
  const head = await deps.designs.version(project, result === 'done' ? base : 'head');
  if (result === 'stale') return headMoved(head?.id ?? 'unknown');
  if (result === 'named') return fail(409, 'already_named', `The head is named ${head?.name ?? ''} already.`);
  if (!head) return fail(404, 'project_not_found', 'No such design.');
  return { ok: true as const, value: { version: withoutFiles(head), inserted: [] } };
}

export async function lockScreen(deps: EditDeps, project: string, screen: string, holder: Holder) {
  const design = await deps.designs.design(project);
  if (!design) return fail(404, 'project_not_found', 'No such design.');
  const taken = deps.locks.take(project, screen, holder, deps.runtime.now());
  if (!taken.ok) return lockedBy(taken.lock);
  return { ok: true as const, value: taken.lock };
}
