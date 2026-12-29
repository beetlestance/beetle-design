/* Agents' editing API for a design (D2 step 3): small reads (outline, one element, search, what
   changed) and edits by operation, all or none, as one checkpoint after the head they were
   written against. Screens an edit touches are locked to its holder (decision 006). */
import { fileHolding, flatPath, idsBeside } from '@beetle-design/contracts/folders';
import { setImmediate } from 'node:timers/promises';
import type { DesignCreateResponse, DesignFile, DesignOperationsResponse } from '@beetle-design/contracts';
import { operationSteps, screenOf, type DesignOperation } from '../domain/design-edit.js';
import { ensureIds, markupOf, MarkupError } from '../domain/design-html.js';
import { outline, screenOutline } from '../domain/design-outline.js';
import { changes, search } from '../domain/design-read.js';
import { partsOf, screensPlacing } from '../domain/handoff-parts.js';
import { describeProblem, type DesignProblem, type DesignText } from '../domain/design.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignVersion } from '../ports/design-store.js';
import { createDesign, storeChecked, withoutFiles } from './design.js';
import { lockKey, type DesignLocks, type Holder, type Lock } from './design-locks.js';
import {
  directionClosed,
  findDirection,
  noDirection,
  openDirection,
  readFiles,
  storeInDirection,
  type Place,
  type WorkspaceDeps,
} from './direction-files.js';
import { checkDesign } from './check-design.js';
import { waysOf } from './design-ways.js';
import { inTurns } from './in-turns.js';

export interface EditDeps extends WorkspaceDeps {
  locks: DesignLocks;
  random: () => number;
  /** The address people open, for the links an outline gives. */
  viewer: string;
}

type Files = { version: DesignVersion; files: Map<string, string> };

async function filesOf(deps: WorkspaceDeps, at: Place, version: string): Promise<Outcome<Files>> {
  const read = await readFiles(deps, at, version);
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

/** The design small; with `screen`, that screen's details. */
export async function readOutline(deps: EditDeps, at: Place, version: string, screen?: string) {
  const read = await filesOf(deps, at, version);
  if (!read.ok) return read;
  const editing = deps.locks.held(lockKey(at.project, at.direction), deps.runtime.now());
  const flowsAt = `${deps.viewer}/projects/${encodeURIComponent(at.project)}/design/flows`;
  const asked = { version: read.value.version.id, files: read.value.files, editing, flowsAt };
  const value = screen === undefined ? outline(asked) : screenOutline(asked, screen);
  if (!value) return fail(404, 'screen_not_found', `The design has no screen ${screen}.`);
  return { ok: true as const, value };
}

/** Where an address of a screen is written: its component's file and id. */
function drawnAt(files: ReadonlyMap<string, string>, file: string, address: string) {
  const screen = screenOf(file);
  const found = screen === undefined ? undefined : partsOf(files, screen).addresses.get(address);
  return found && { file: fileHolding(files, found.file, found.id), id: found.id, address };
}

export async function readElement(
  deps: EditDeps,
  at: Place,
  version: string,
  { file, id }: { file: string; id: string },
) {
  const read = await filesOf(deps, at, version);
  if (!read.ok) return read;
  const { files } = read.value;
  const drawn = id.includes('/') ? drawnAt(files, file, id) : { file: fileHolding(files, file, id), id };
  if (!drawn) return fail(404, 'element_not_found', `${file} has no element ${id}.`);
  const text = files.get(drawn.file);
  if (text === undefined || !drawn.file.endsWith('.html'))
    return fail(404, 'element_not_found', `No markup file ${drawn.file}.`);
  const written = 'address' in drawn ? { screens: screensPlacing(files, flatPath(drawn.file)) } : {};
  try {
    const value = { version: read.value.version.id, ...drawn, ...written, ...markupOf(text, drawn.id) };
    return { ok: true as const, value };
  } catch (e) {
    if (e instanceof MarkupError) return fail(404, 'element_not_found', `${file} ${e.message}.`);
    throw e;
  }
}

export async function searchDesign(deps: EditDeps, at: Place, version: string, query: string) {
  const read = await filesOf(deps, at, version);
  if (!read.ok) return read;
  return { ok: true as const, value: { version: read.value.version.id, ...search(read.value.files, query) } };
}

export async function readWays(deps: EditDeps, at: Place, version: string) {
  const read = await filesOf(deps, at, version);
  if (!read.ok) return read;
  const { id } = read.value.version;
  return { ok: true as const, value: { version: id, ...(await waysOf(id, read.value.files)) } };
}

type Paths = Awaited<ReturnType<typeof waysOf>>['flows'];

const flowsIn = async ({ version, files }: Files): Promise<Paths> =>
  files.size === 0 ? [] : (await waysOf(version.id, files)).flows;

/** One flow as it was and as it is; undefined where it goes the same way. */
function flowChange(id: string, before: Paths, after: Paths) {
  const [a, b] = [before.find((f) => f.id === id), after.find((f) => f.id === id)];
  const [was, is] = [a?.path ?? [], b?.path ?? []];
  if (was.join() === is.join()) return undefined;
  return { id, name: (b ?? a)?.name ?? id, before: was, after: is };
}

/** The flows that go another way, or are only in one of the two. */
async function flowChanges(from: Files, to: Files) {
  const [before, after] = [await flowsIn(from), await flowsIn(to)];
  const ids = new Set([...before, ...after].map((f) => f.id));
  return [...ids].flatMap((id) => flowChange(id, before, after) ?? []);
}

/** The checkpoint before `version`: a direction's first one is compared with where it started. */
async function previousOf(deps: EditDeps, at: Place, { seq }: DesignVersion): Promise<Outcome<string | undefined>> {
  if (at.direction !== undefined) {
    if (seq > 1) return { ok: true, value: await deps.directions.checkpoint(at.project, at.direction, seq - 1) };
    const found = await findDirection(deps, at.project, at.direction);
    return found.ok ? { ok: true, value: found.value.from.id } : found;
  }
  const { versions } = await deps.designs.versions(at.project, 200);
  const previous = versions.find((v) => v.seq === seq - 1);
  if (!previous && seq > 1)
    return fail(404, 'version_not_found', 'The version before is too old; name it with against.');
  return { ok: true, value: previous?.id };
}

/** A version to compare with: one of the place's own, or for a direction one of the design's. */
async function comparedWith(deps: EditDeps, at: Place, version: string) {
  const own = await filesOf(deps, at, version);
  if (own.ok || at.direction === undefined || own.failure.error !== 'version_not_found') return own;
  return filesOf(deps, { project: at.project }, version);
}

/** What `version` changed against `against`, by default the checkpoint before it. */
export async function readChanges(deps: EditDeps, at: Place, version: string, against: string | undefined) {
  const to = await filesOf(deps, at, version);
  if (!to.ok) return to;
  const previous =
    against === undefined ? await previousOf(deps, at, to.value.version) : { ok: true as const, value: against };
  if (!previous.ok) return previous;
  const from =
    previous.value === undefined
      ? { ok: true as const, value: { version: to.value.version, files: new Map<string, string>() } }
      : await comparedWith(deps, at, previous.value);
  if (!from.ok) return from;
  return {
    ok: true as const,
    value: {
      from: from.value.version.id,
      to: to.value.version.id,
      ...changes(from.value.files, to.value.files),
      // With nothing before there is no path to differ from.
      flows: previous.value === undefined ? [] : await flowChanges(from.value, to.value),
    },
  };
}

const headMoved = (at: Place, head: string) =>
  fail(
    409,
    'head_moved',
    `The ${at.direction === undefined ? 'design' : 'direction'}'s head is ${head}; read what changed since your base and send the operations again.`,
  );

export interface Edit extends Place {
  base: string;
  operations: readonly DesignOperation[];
  message: string | undefined;
  holder: Holder;
}

/** The files with an id on every element, a file at a time. */
async function withIds(files: readonly DesignText[], random: () => number): Promise<DesignText[]> {
  const all = new Map(files.map((f) => [f.path, f.text]));
  for (const { path, text } of files) {
    if (path.endsWith('.html')) all.set(path, ensureIds(text, random, idsBeside(all, path)).text);
    await setImmediate();
  }
  return [...all].map(([path, text]) => ({ path, text }));
}

/** Creates a design from an agent's or a person's files: a new project named as its design.json
    says, or the design of an existing screenshot project. Elements without a `data-id` get one. */
export async function addDesign(
  deps: EditDeps,
  project: string,
  {
    files,
    message,
    by,
    organisation,
  }: { files: readonly DesignText[]; message: string | null; by: string; organisation: string | null },
): Promise<Outcome<DesignCreateResponse>> {
  // Checked before ids are given, which needs well-shaped markup.
  const problems = await checkDesign(files);
  if (problems.length)
    return refused(422, 'design_invalid', `Nothing was created: ${problems.map(describeProblem).join('; ')}`, problems);
  const identified = await withIds(files, deps.random);
  const { name } = JSON.parse(files.find((f) => f.path === 'design.json')?.text ?? '{}') as DesignFile;
  const created = await createDesign(deps, { id: project, name, files: identified, message, by, organisation });
  if (!created.ok) return created;
  if (created.value === 'elsewhere') return fail(404, 'project_not_found', 'No such project.');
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
  const key = lockKey(edit.project, edit.direction);
  const other = screensOf(touched)
    .map((screen) => deps.locks.holder(key, screen, now))
    .find((lock) => lock && (lock.by !== edit.holder.by || lock.agent !== edit.holder.agent));
  return other ? lockedBy(other) : undefined;
}

async function notStored(deps: EditDeps, at: Place, why: 'stale' | 'missing' | 'closed') {
  if (why === 'closed') return directionClosed();
  if (why === 'missing') return at.direction === undefined ? noDesign() : noDirection();
  const head =
    at.direction === undefined
      ? await deps.designs.version(at.project, 'head')
      : await deps.directions.version(at.project, at.direction, 'head');
  return headMoved(at, head?.id ?? 'unknown');
}

const noDesign = () => fail(404, 'project_not_found', 'No such design.');

/** Stores the edited files after the base, in the design or in the direction. */
async function storeEdit(deps: EditDeps, edit: Edit, files: DesignText[]) {
  const next = { files, message: edit.message ?? null, by: edit.holder.by };
  if (edit.direction === undefined) return storeChecked(deps, edit.project, edit.base, { ...next, named: false });
  const found = await openDirection(deps, edit.project, edit.direction);
  if (!found.ok) return found.failure.error === 'direction_closed' ? 'closed' : 'missing';
  return storeInDirection(deps, edit.project, { direction: found.value, base: edit.base }, next);
}

/** Applies the operations as one checkpoint, or refuses them all. */
export async function editDesign(deps: EditDeps, edit: Edit): Promise<Outcome<DesignOperationsResponse>> {
  if (edit.direction !== undefined) {
    const open = await openDirection(deps, edit.project, edit.direction);
    if (!open.ok) return open;
  }
  const head = await filesOf(deps, edit, 'head');
  if (!head.ok) return head;
  if (head.value.version.id !== edit.base) return headMoved(edit, head.value.version.id);
  const applied = await inTurns(operationSteps(head.value.files, edit.operations, deps.random));
  if (!applied.ok)
    return refused(
      422,
      'operation_refused',
      `Nothing was changed: ${applied.problems.map(describeProblem).join('; ')}`,
      applied.problems,
    );
  const { files, touched, inserted } = applied.edited;
  const texts = [...files].map(([path, text]) => ({ path, text }));
  const problems = await checkDesign(texts);
  if (problems.length)
    return refused(422, 'design_invalid', `Nothing was changed: ${problems.map(describeProblem).join('; ')}`, problems);
  // Checked and taken with no await between, so no other holder can slip in.
  const locked = lockedOut(deps, edit, touched);
  if (locked) return locked;
  const now = deps.runtime.now();
  for (const screen of screensOf(touched))
    deps.locks.take(lockKey(edit.project, edit.direction), screen, edit.holder, now);
  const stored = await storeEdit(deps, edit, texts);
  return typeof stored === 'string'
    ? notStored(deps, edit, stored)
    : { ok: true, value: { version: stored, inserted } };
}

/** Names the head checkpoint as the next named version. */
export async function nameVersion(deps: EditDeps, project: string, base: string, message: string) {
  const result = await deps.designs.name(project, base, message);
  if (result === 'missing') return fail(404, 'project_not_found', 'No such design.');
  const head = await deps.designs.version(project, result === 'done' ? base : 'head');
  if (result === 'stale') return headMoved({ project }, head?.id ?? 'unknown');
  if (result === 'named') return fail(409, 'already_named', `The head is named ${head?.name ?? ''} already.`);
  if (!head) return fail(404, 'project_not_found', 'No such design.');
  return { ok: true as const, value: { version: withoutFiles(head), inserted: [] } };
}

export async function lockScreen(deps: EditDeps, at: Place, screen: string, holder: Holder) {
  if (at.direction !== undefined) {
    const open = await openDirection(deps, at.project, at.direction);
    if (!open.ok) return open;
  } else if (!(await deps.designs.design(at.project))) return noDesign();
  const taken = deps.locks.take(lockKey(at.project, at.direction), screen, holder, deps.runtime.now());
  if (!taken.ok) return lockedBy(taken.lock);
  return { ok: true as const, value: taken.lock };
}
