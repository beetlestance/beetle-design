/* Where each component and Stylesheet page stands at a version, and which states changed only by
   them (docs/system/designs.md#approving-components-and-pages). Decided here from the versions'
   files; nothing is stored for a state, so withdrawing an approval asks for those states again. */
import {
  iconComponent,
  type DesignComment,
  type DesignPartApproval,
  type DesignPartStand,
} from '@beetle-design/contracts';
import { stateKey, type StateDecision } from '../domain/design-review.js';
import {
  changedBetween,
  componentFile,
  coverOf,
  partKey,
  partsIn,
  pieceOf,
  withPartsOf,
  type PartRef,
} from '../domain/design-units.js';
import type { Files } from '../domain/handoff-parts.js';
import { partsOf } from '../domain/handoff-parts.js';
import { reviewStatus, type StatusComment } from '../domain/review-status.js';
import { looksOf, readVersion, type Version } from '../domain/screen-differs.js';
import { boundedCache } from './bounded-cache.js';
import { reader, versionOf, type CarryDeps } from './carried-approvals.js';
import { hashOfLooks } from './screen-comparison.js';

type Read = ReturnType<typeof reader>;
type Cover = Map<string, string>;
type Covers = Map<string, { ref: PartRef; cover: Cover }>;

/* A version's files never change: what each part covers there, by hashes, and what a state's change
   between two versions is due to (null: not to parts alone). */
const covers = boundedCache<string, Covers>(2_000, (c) => c.size * 20 + 1);
const dueTo = boundedCache<string, PartRef[] | null>(100_000, (refs) => (refs?.length ?? 0) + 1);

/** The version as a reader sees it, so that where presses lead ends no approval. */
const seenOf = async (read: Read, id: string): Promise<Version> => versionOf(await read(id)).seen();

async function coversAt(read: Read, project: string, id: string): Promise<Covers> {
  const key = `${project}|${id}`;
  const known = covers.get(key);
  if (known) return known;
  const { files, memo } = await seenOf(read, id);
  const made: Covers = new Map(
    partsIn(files, memo).map((ref) => {
      const cover = [...coverOf(files, ref, memo)].map(([name, text]) => [name, hashOfLooks(text)] as const);
      return [partKey(ref), { ref, cover: new Map(cover) }];
    }),
  );
  covers.set(key, made);
  return made;
}

/** What of the part differs between the two; empty when it is the same, also when in neither. */
const differs = (before: Covers, after: Covers, key: string) =>
  changedBetween(before.get(key)?.cover ?? new Map(), after.get(key)?.cover ?? new Map());

/** The files that differ, or the tokens, as the answer names them. */
const namesOf = (keys: string[]) => keys.map((key) => key.replace(/ \([a-z0-9-]+\)$/, ''));

interface Held {
  approval: DesignPartApproval;
  /** What differs at the shown version from what was approved: empty while the approval holds. */
  changed: string[];
}

/** Each approved part, and whether what was approved is what the version has. */
async function heldAt(read: Read, project: string, shown: string, approvals: readonly DesignPartApproval[]) {
  const out = new Map<string, Held>();
  if (approvals.length === 0) return out;
  const now = await coversAt(read, project, shown);
  for (const approval of approvals) {
    const then = await coversAt(read, project, approval.version);
    const key = partKey(approval);
    out.set(key, { approval, changed: [...new Set(namesOf(differs(then, now, key)))] });
  }
  return out;
}

/** The comments a part counts: its component's, the icons', or the artworks'. */
function commentsOf(files: Files, version: Version, ref: PartRef, comments: readonly DesignComment[]) {
  const on = (c: DesignComment): boolean => {
    if (c.component === undefined) return false;
    if (ref.kind === 'component') return c.component === ref.name;
    if (ref.name === 'icons') return c.component === iconComponent;
    return ref.name === 'artwork' && pieceOf(files, componentFile(c.component), version.memo) === 'artwork';
  };
  return comments.filter(on) as (DesignComment & StatusComment)[];
}

/** Every component and page of the version, with where it stands. */
export async function partStands(
  deps: CarryDeps,
  project: string,
  shown: string,
  { approvals, comments }: { approvals: readonly DesignPartApproval[]; comments: readonly DesignComment[] },
): Promise<DesignPartStand[]> {
  const read = reader(deps, project);
  const now = await coversAt(read, project, shown);
  const held = await heldAt(read, project, shown, approvals);
  const version = await seenOf(read, shown);
  return [...now.values()].map(({ ref }) => {
    const found = held.get(partKey(ref));
    const holds = found && found.changed.length === 0;
    const decision = holds ? { decision: 'approved' as const, decidedAt: found.approval.decidedAt } : undefined;
    const status = reviewStatus(decision, commentsOf(version.files, version, ref, comments));
    if (!found) return { ...ref, status };
    const { version: at, decidedAt, decidedBy } = found.approval;
    return {
      ...ref,
      status,
      approval: { version: at, decidedAt, decidedBy },
      ...(found.changed.length > 0 && { changed: found.changed }),
    };
  });
}

/** The version with the screen's entry holding only this state: another state added or changed
    beside it draws it no differently. */
function onlyState(files: Files, screen: string, state: string): Files {
  const all = JSON.parse(files.get('states.json') ?? '{}') as {
    screens?: Record<string, { states?: { id: string }[] } | undefined>;
  };
  const entry = all.screens?.[screen];
  if (!entry?.states) return files;
  const states = entry.states.filter((s) => s.id === state);
  return new Map(files).set('states.json', JSON.stringify({ screens: { [screen]: { ...entry, states } } }));
}

/** Whether the part's files can reach the screen; tokens reach any. */
function reaches(versions: Version[], screen: string, { kind, name }: PartRef): boolean {
  const drawn = versions.flatMap((v) => [...partsOf(v.files, screen, v.memo.elements).components]);
  if (kind === 'component') return drawn.includes(componentFile(name));
  if (name === 'icons') return drawn.includes(componentFile(iconComponent));
  if (name !== 'artwork') return true;
  return versions.some((v) => drawn.some((path) => pieceOf(v.files, path, v.memo) === 'artwork'));
}

interface Judged {
  screen: string;
  state: string;
  before: Version;
  after: Version;
  changed: PartRef[];
}

/** The parts that alone make the state look different: put back as they were, it is drawn as
    approved. Null when it also changed some other way, or not by any part. */
function partsBehind({ screen, state, before, after, changed }: Judged): PartRef[] | null {
  const { memo } = after;
  const now = onlyState(after.files, screen, state);
  const then = onlyState(before.files, screen, state);
  const target = looksOf(readVersion(then, memo), screen);
  const reaching = changed.filter((ref) => reaches([before, after], screen, ref));
  const same = (parts: PartRef[]) =>
    looksOf(readVersion(withPartsOf(before.files, now, parts, memo), memo), screen) === target;
  if (reaching.length === 0 || !same(reaching)) return null;
  const needed = reaching.filter((ref) => !same(reaching.filter((other) => other !== ref)));
  if (needed.length === 0) return null;
  return same(needed) ? needed : reaching;
}

async function behind(
  read: Read,
  project: string,
  { from, to }: { from: string; to: string },
  at: { screen: string; state: string },
): Promise<PartRef[] | null> {
  const key = `${project}|${from}|${to}|${stateKey(at.screen, at.state)}`;
  let found = dueTo.get(key);
  if (found === undefined) {
    const [then, now] = [await coversAt(read, project, from), await coversAt(read, project, to)];
    const all = new Map([...then, ...now]);
    const changed = [...all].filter(([part]) => differs(then, now, part).length > 0).map(([, { ref }]) => ref);
    const versions = { before: await seenOf(read, from), after: await seenOf(read, to) };
    found = changed.length > 0 ? partsBehind({ ...at, ...versions, changed }) : null;
    dueTo.set(key, found);
  }
  return found;
}

/** A state whose approval does not carry by itself, and which only parts changed. */
export interface PartChange {
  screen: string;
  state: string;
  by: PartRef[];
  /** Those of `by` not approved as they are; none: the state's approval holds. */
  needs: PartRef[];
}

export async function partChanges(
  deps: CarryDeps,
  project: string,
  shown: string,
  {
    decisions,
    lapsed,
    approvals,
  }: {
    decisions: ReadonlyMap<string, StateDecision>;
    lapsed: ReadonlySet<string>;
    approvals: readonly DesignPartApproval[];
  },
): Promise<PartChange[]> {
  if (lapsed.size === 0) return [];
  const read = reader(deps, project);
  const held = await heldAt(read, project, shown, approvals);
  const holds = (ref: PartRef) => held.get(partKey(ref))?.changed.length === 0;
  const out: PartChange[] = [];
  for (const key of lapsed) {
    const decision = decisions.get(key);
    if (decision?.decision !== 'approved') continue;
    const { screen, state, version } = decision;
    const by = await behind(read, project, { from: version, to: shown }, { screen, state });
    if (by) out.push({ screen, state, by, needs: by.filter((ref) => !holds(ref)) });
  }
  return out;
}
