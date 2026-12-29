/* Where each component and Stylesheet page stands at a version, and which states changed only by
   them (docs/system/designs.md#approving-components-and-pages). Decided here from the versions'
   files; nothing is stored for a state, so withdrawing an approval asks for those states again. */
import { withoutUnpointedIds } from '@beetle-design/contracts/leads';
import {
  iconComponent,
  type DesignComment,
  type DesignPartApproval,
  type DesignPartStand,
} from '@beetle-design/contracts';
import { setImmediate } from 'node:timers/promises';
import type { StateDecision } from '../domain/design-review.js';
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
import { reviewStatus, type StatusComment } from '../domain/review-status.js';
import { looksOf, placedBy, readVersion, stateEntry, type Version } from '../domain/screen-differs.js';
import { boundedCache, entryBytes, megabytes, sharedCache } from './bounded-cache.js';
import { reader, versionOf, type CarryDeps } from './carried-approvals.js';
import { hashOfLooks } from './screen-comparison.js';

export type Read = ReturnType<typeof reader>;
type Cover = Map<string, string>;
export type Covers = Map<string, { ref: PartRef; cover: Cover }>;

const coverBytes = (covers: Covers, key: string) =>
  [...covers.values()].reduce((sum, { cover }) => sum + 250 + 130 * cover.size, entryBytes(key));

/* A version's files never change: what each part covers there, by hashes, what a screen's change
   between two versions is due to (null: not to parts alone), and whether a state's own entry is as
   it was. Only what was concluded is kept, never a version that was read: that holds everything
   parsed from the files. */
const covers = sharedCache<Covers>(megabytes(8), coverBytes);
const dueTo = sharedCache<PartRef[] | null>(megabytes(4), (refs, key) => entryBytes(key) + 60 * (refs?.length ?? 0));
const entries = boundedCache<string, boolean>(megabytes(8), (_, key) => entryBytes(key));

/** The version as a reader sees it, so that where presses lead ends no approval. */
export const seenOf = async (read: Read, id: string): Promise<Version> => versionOf(await read(id), read.memo).seen();

export async function coversAt(read: Read, project: string, id: string): Promise<Covers> {
  return covers(`${project}|${id}`, async () => {
    const { files, memo } = await seenOf(read, id);
    await setImmediate();
    return new Map(
      partsIn(files, memo).map((ref) => {
        const cover = [...coverOf(files, ref, memo)].map(
          ([name, text]) => [name, hashOfLooks(withoutUnpointedIds(text))] as const,
        );
        return [partKey(ref), { ref, cover: new Map(cover) }];
      }),
    );
  });
}

/** What of the part differs between the two; empty when it is the same, also when in neither. */
export const differs = (before: Covers, after: Covers, key: string) =>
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
  // Many approvals are of one version: held here, so that none is read twice for one answer.
  const versions = new Map<string, Covers>();
  for (const approval of approvals) {
    const then = versions.get(approval.version) ?? (await coversAt(read, project, approval.version));
    versions.set(approval.version, then);
    const key = partKey(approval);
    out.set(key, { approval, changed: [...new Set(namesOf(differs(then, now, key)))] });
  }
  return out;
}

/** The comments a part counts: its component's, or its page's, also those on the icons and artworks
    the page shows. */
function commentsOf(now: Covers, ref: PartRef, comments: readonly DesignComment[]) {
  const artwork = now.get(partKey({ kind: 'page', name: 'artwork' }))?.cover;
  const on = (c: DesignComment): boolean => {
    if (c.component === undefined) return ref.kind === 'page' && c.style?.page === ref.name;
    if (ref.kind === 'component') return c.component === ref.name;
    if (ref.name === 'icons') return c.component === iconComponent;
    return ref.name === 'artwork' && artwork?.has(componentFile(c.component)) === true;
  };
  return comments.filter(on) as (DesignComment & StatusComment)[];
}

/** Every component and page of the version, with where it stands. Asked every few seconds, so a
    version already read is not read again. */
export async function partStands(
  deps: CarryDeps,
  project: string,
  shown: string,
  { approvals, comments }: { approvals: readonly DesignPartApproval[]; comments: readonly DesignComment[] },
): Promise<DesignPartStand[]> {
  const read = reader(deps, project);
  const now = await coversAt(read, project, shown);
  const held = await heldAt(read, project, shown, approvals);
  return [...now.values()].map(({ ref }) => {
    const found = held.get(partKey(ref));
    const holds = found && found.changed.length === 0;
    const decision = holds ? { decision: 'approved' as const, decidedAt: found.approval.decidedAt } : undefined;
    const status = reviewStatus(decision, commentsOf(now, ref, comments));
    if (!found) return { ...ref, status };
    const { version: at, decidedAt, decidedBy, alone } = found.approval;
    return {
      ...ref,
      status,
      approval: { version: at, decidedAt, decidedBy, ...(alone && { alone }) },
      ...(found.changed.length > 0 && { changed: found.changed }),
    };
  });
}

/** The screen's entry in states.json: its profiles and states. */
function entryOf(version: Version, screen: string) {
  return stateEntry(version, screen) as { states?: { id: string }[] } | undefined;
}

/** Whether the state's own entry, with its screen's profiles, is as it was. Another state added or
    changed beside it draws it no differently. */
function sameEntry(before: Version, after: Version, screen: string, state: string): boolean {
  const own = (version: Version) => {
    const entry = entryOf(version, screen);
    return JSON.stringify({ ...entry, states: entry?.states?.filter((s) => s.id === state) });
  };
  return own(before) === own(after);
}

/** The files with the screen's entry holding no state, so that its states are judged together. */
function withoutStates(files: Files, screen: string): Files {
  const all = JSON.parse(files.get('states.json') ?? '{}') as { screens?: Record<string, object | undefined> };
  const entry = { ...all.screens?.[screen], states: [] };
  return new Map(files).set('states.json', JSON.stringify({ screens: { [screen]: entry } }));
}

/** The parts among `changed` whose files can reach the screen; tokens reach any. What the screen
    draws is read once for all of them. */
export function reachingOf(versions: Version[], screen: string, changed: PartRef[]): PartRef[] {
  const drawn = versions.map((v) => ({ v, paths: [...placedBy(v, screen).components] }));
  const paths = new Set(drawn.flatMap((d) => d.paths));
  const artwork = () => versions.some((v) => [...paths].some((path) => pieceOf(v.files, path, v.memo) === 'artwork'));
  return changed.filter(({ kind, name }) => {
    if (kind === 'component') return paths.has(componentFile(name));
    if (name === 'icons') return paths.has(componentFile(iconComponent));
    return name !== 'artwork' || artwork();
  });
}

interface Judged {
  screen: string;
  before: Version;
  after: Version;
  changed: PartRef[];
}

/** No part put back changes these, so where one differs the screen did not change by parts alone. */
const besideParts = (screen: string) => ['design.json', `screens/${screen}.html`];

/** The parts that alone make the screen look different: put back as they were, it is drawn as it
    was. Null when it also changed some other way, or not by any part. */
async function partsBehind(judged: Judged): Promise<PartRef[] | null> {
  const { screen, before, after, changed } = judged;
  const { memo } = after;
  const reaching = reachingOf([before, after], screen, changed);
  if (reaching.length === 0) return null;
  const look = (files: Files) => looksOf(readVersion(withoutStates(files, screen), memo), screen);
  await setImmediate();
  const target = look(before.files);
  const tried = new Map<string, boolean>();
  const same = async (parts: PartRef[]) => {
    const key = parts.map(partKey).join(',');
    let found = tried.get(key);
    if (found === undefined) {
      await setImmediate();
      tried.set(key, (found = look(withPartsOf(before.files, after.files, parts, memo)) === target));
    }
    return found;
  };
  if (!(await same(reaching))) return null;
  const needed: PartRef[] = [];
  for (const ref of reaching) if (!(await same(reaching.filter((other) => other !== ref)))) needed.push(ref);
  if (needed.length === 0) return null;
  return (await same(needed)) ? needed : reaching;
}

async function behind(
  read: Read,
  project: string,
  { from, to }: { from: string; to: string },
  { screen, state }: { screen: string; state: string },
): Promise<PartRef[] | null> {
  const pair = `${project}|${from}|${to}`;
  const versions = async () => ({ before: await seenOf(read, from), after: await seenOf(read, to) });
  const entry = `${pair}|${screen}/${state}`;
  let unmoved = entries.get(entry);
  if (unmoved === undefined) {
    const { before, after } = await versions();
    unmoved = sameEntry(before, after, screen, state);
    entries.set(entry, unmoved);
  }
  if (!unmoved) return null;
  return dueTo(`${pair}|${screen}`, async () => {
    const { before, after } = await versions();
    if (besideParts(screen).some((path) => before.files.get(path) !== after.files.get(path))) return null;
    const [then, now] = [await coversAt(read, project, from), await coversAt(read, project, to)];
    const all = new Map([...then, ...now]);
    const changed = [...all].filter(([part]) => differs(then, now, part).length > 0).map(([, { ref }]) => ref);
    return changed.length > 0 ? partsBehind({ screen, before, after, changed }) : null;
  });
}

/** A state whose approval does not carry by itself, and which only parts changed. */
export interface PartChange {
  screen: string;
  state: string;
  by: PartRef[];
  /** Those of `by` not approved as they are, or approved by themselves; none: the state's approval
      holds. */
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
  // One approved by itself settles no state.
  const settles = (ref: PartRef) => {
    const found = held.get(partKey(ref));
    return found?.changed.length === 0 && !found.approval.alone;
  };
  const out: PartChange[] = [];
  for (const key of lapsed) {
    const decision = decisions.get(key);
    if (decision?.decision !== 'approved') continue;
    const { screen, state, version } = decision;
    const by = await behind(read, project, { from: version, to: shown }, { screen, state });
    if (by) out.push({ screen, state, by, needs: by.filter((ref) => !settles(ref)) });
  }
  return out;
}
