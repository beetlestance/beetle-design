/* A state that moved to another screen, or was renamed, and is drawn the same takes its approval
   along (docs/system/designs.md#states-that-moved). Nothing is stored for the new place: it is
   worked out from the kept comparisons each time it is asked for, so withdrawing it withdraws the
   approval at the place it came from. */
import { setImmediate } from 'node:timers/promises';
import { comparisonsFor, movedCarry, type Found } from '../domain/approval-carry.js';
import { onState, stateKey, type ScreenStates, type StateDecision } from '../domain/design-review.js';
import type { Place } from '../domain/moved-states.js';
import { reviewStatus, type StatusComment } from '../domain/review-status.js';
import type { DesignComment, DesignPartApproval } from '@beetle-design/contracts';
import {
  carriedOver,
  findings,
  hashOf,
  knownHash,
  lapsedApprovals,
  reader,
  type CarryDeps,
  type Lapsed,
} from './carried-approvals.js';
import { entryBytes, megabytes, sharedCache } from './bounded-cache.js';
import { partChanges, type PartChange } from './part-approvals.js';
import { comparisonOf } from './screen-comparison.js';
import { screenStatesOf } from './state-decisions.js';

type Deps = CarryDeps & Parameters<typeof screenStatesOf>[0];
type Version = Parameters<typeof carriedOver>[2];

interface Source {
  decision: StateDecision;
  place: Place;
}

/** One state at a new place, held against the states approved at one version. */
interface Claim {
  to: Place;
  /** The states it could be; `names` are their comparisons, undefined when it cannot be one. */
  could: { approved: Source | undefined; names: string[] | undefined }[];
}

/** A state approved and not since spoken against. */
const stands = (decision: StateDecision, comments: readonly DesignComment[]) =>
  reviewStatus(
    decision,
    comments.filter((c): c is DesignComment & StatusComment => onState(c, decision.screen, decision.state)),
  ) === 'approved';

interface Pair {
  project: string;
  from: string;
  shown: string;
}

/** One state new since `from`: what each it could be was made of there, and the comparisons of it. */
interface Move {
  to: Place;
  could: { place: Place; before: string; names: string[] | undefined }[];
}

/* A version's files never change, so neither do the moves between two. */
const namesBytes = (names: string[] | undefined) => names?.reduce((sum, name) => sum + 30 + name.length, 0) ?? 0;
const kept = sharedCache<Move[]>(megabytes(4), (moves, key) =>
  moves.reduce((sum, m) => m.could.reduce((all, c) => all + 250 + namesBytes(c.names), sum + 150), entryBytes(key)),
);

async function movesBetween(deps: Deps, { project, from, shown }: Pair): Promise<Move[]> {
  const key = `${project}|${from}|${shown}`;
  return kept(key, async () => {
    const read = reader(deps, project);
    const files = { before: await read(from), after: await read(shown) };
    const found = await comparisonOf(key, async () => ({ ok: true, value: [files.before, files.after] as const }));
    // The files are at hand, so there is nothing that can fail.
    if (!found.ok) throw new Error(found.failure.message);
    const moves: Move[] = [];
    for (const { screen, before, after, moved = [] } of found.value.screens) {
      // What each is made of is worked out already: not to be done again for the approvals.
      if (before !== null) knownHash(from, screen, before);
      knownHash(shown, screen, after);
      for (const was of moved.flatMap((m) => m.from)) knownHash(from, was.screen, was.before);
      if (moved.length > 0) await setImmediate();
      for (const { state, from: places } of moved)
        moves.push({
          to: { screen, state },
          could: places.map(({ before, ...place }) => ({
            place,
            before,
            names: comparisonsFor(files, { screen, state, from: place }, { before, after }),
          })),
        });
    }
    return moves;
  });
}

/** What the states new since `from` could have been, with those of them approved there. */
async function claimsFrom(deps: Deps, pair: Pair, approved: ReadonlyMap<string, StateDecision>): Promise<Claim[]> {
  const read = reader(deps, pair.project);
  const claims: Claim[] = [];
  for (const { to, could } of await movesBetween(deps, pair)) {
    const judged: Claim['could'] = [];
    for (const { place, before, names } of could) {
      const decision = approved.get(stateKey(place.screen, place.state));
      // One approved at another version counts where its screen is the same in both.
      const holds =
        decision !== undefined &&
        (decision.version === pair.from || (await hashOf(read, decision.version, place.screen)) === before);
      judged.push({ approved: holds ? { decision, place } : undefined, names });
    }
    if (judged.some((c) => c.approved?.decision.version === pair.from)) claims.push({ to, could: judged });
  }
  return claims;
}

/** Every state new at `shown` that an approved state gone from its place may be. */
async function claimsAt(
  deps: Deps,
  project: string,
  shown: Version,
  { decisions, comments }: Stored,
): Promise<Claim[]> {
  const has: ScreenStates = await screenStatesOf(deps, await deps.designs.version(project, shown.id));
  const earlier = await carriedOver(deps, project, shown, decisions);
  const approved = new Map(
    earlier.filter((d) => stands(d, comments)).map((d) => [stateKey(d.screen, d.state), d] as const),
  );
  const gone = [...approved.values()].filter((d) => !has.get(d.screen)?.includes(d.state));
  const claims: Claim[] = [];
  for (const from of new Set(gone.map((d) => d.version)))
    claims.push(...(await claimsFrom(deps, { project, from, shown: shown.id }, approved)));
  return claims;
}

function foundOf(names: string[] | undefined, same: ReadonlyMap<string, boolean>): Found {
  if (!names || names.some((name) => same.get(name) === false)) return 'differs';
  return names.every((name) => same.get(name) === true) ? 'same' : 'unknown';
}

type Carried = NonNullable<ReturnType<typeof carried>>;

/** The approval a claim gives its new place; undefined when it gives none. `from` are the places
    found to be drawn the same: what a withdrawal takes with it. */
function carried({ to, could }: Claim, same: ReadonlyMap<string, boolean>) {
  const judged = could.map((c) => ({ ...c, found: foundOf(c.names, same) }));
  const verdict = movedCarry(judged.map(({ approved, found }) => ({ approved: approved !== undefined, found })));
  if (verdict === 'none') return undefined;
  const sources = judged.flatMap(({ approved, found }) =>
    approved && found !== 'differs' ? [{ ...approved, found }] : [],
  );
  const found = sources.filter((s) => s.found === 'same');
  // Nothing is said to wait for a comparison while only a less likely one is approved.
  if (found.length === 0 && !judged[0]?.approved) return undefined;
  // One drawn the same before one not compared yet, then the newest.
  const [best] = (found.length > 0 ? found : sources).sort((a, b) =>
    b.decision.decidedAt.localeCompare(a.decision.decidedAt),
  );
  if (!best) return undefined;
  const decision: StateDecision = { ...best.decision, ...to };
  return { decision, verdict, from: found.map((s) => s.place) };
}

export interface Stored {
  /** One for each decided state (stateDecisions). */
  decisions: readonly StateDecision[];
  comments: readonly DesignComment[];
}

export interface Approvals extends Lapsed {
  /** One for each decided state at the version: the stored ones, and those that came along with a
      state that moved. */
  decisions: StateDecision[];
  /** Those that came along. */
  moved: StateDecision[];
  /** Of `lapsed`, the states nothing approved that may yet prove to be ones that moved. They are not
      to be approved "again". */
  unasked: Set<string>;
  /** The states only components or pages changed; those with nothing left to approve are not in
      `lapsed`. */
  partChanges: PartChange[];
}

/** Whether a place keeps what it has: its own approval while it holds, and when it is the later
    one; one that came along, unless the next is found to hold. */
function keeps(own: StateDecision | undefined, next: Carried, { came, lapsed }: { came: boolean; lapsed: boolean }) {
  if (came) return next.verdict !== 'holds';
  return own !== undefined && (!lapsed || own.decidedAt >= next.decision.decidedAt);
}

/** Gives each new place the approval its claim carries, in all that is passed. */
function comeAlong(
  claims: readonly Claim[],
  same: ReadonlyMap<string, boolean>,
  { at, lapsed, pending }: Lapsed & { at: Map<string, StateDecision> },
) {
  const moved = new Map<string, StateDecision>();
  const covered = new Set(at.keys());
  const unasked = new Set<string>();
  for (const claim of claims) {
    const found = carried(claim, same);
    if (!found) continue;
    const key = stateKey(claim.to.screen, claim.to.state);
    if (keeps(at.get(key), found, { came: moved.has(key), lapsed: lapsed.has(key) })) continue;
    moved.set(key, found.decision);
    at.set(key, found.decision);
    lapsed.delete(key);
    pending.delete(key);
    unasked.delete(key);
    if (found.verdict !== 'pending') continue;
    lapsed.add(key);
    pending.add(key);
    if (!covered.has(key)) unasked.add(key);
  }
  return { moved, unasked };
}

/** The approvals as they are at a version. */
export async function approvalsAt(
  deps: Deps,
  project: string,
  shown: Version,
  stored: Stored & { parts: readonly DesignPartApproval[] },
): Promise<Approvals> {
  // The moves first: comparing the versions says what each screen is made of.
  const claims = await claimsAt(deps, project, shown, stored);
  const { lapsed, pending } = await lapsedApprovals(deps, project, shown, stored.decisions);
  const same = await findings(
    deps,
    project,
    claims.flatMap((c) => c.could.flatMap((x) => x.names ?? [])),
  );
  const at = new Map(stored.decisions.map((d) => [stateKey(d.screen, d.state), d]));
  const { moved, unasked } = comeAlong(claims, same, { at, lapsed, pending });
  const changes = await settle(deps, project, shown, { decisions: at, lapsed, pending, approvals: stored.parts });
  const answered = { decisions: [...at.values()], moved: [...moved.values()], partChanges: changes };
  return { ...answered, lapsed, pending, unasked };
}

/** Keeps the approval of each state that only approved components and pages changed. */
async function settle(
  deps: Deps,
  project: string,
  shown: Version,
  { decisions, lapsed, pending, approvals }: Lapsed & Parameters<typeof partChanges>[3],
) {
  const changes = await partChanges(deps, project, shown.id, { decisions, lapsed, approvals });
  for (const { screen, state, needs } of changes) {
    if (needs.length > 0) continue;
    lapsed.delete(stateKey(screen, state));
    pending.delete(stateKey(screen, state));
  }
  return changes;
}

/** The places the approvals of these states of a screen came from, at any of the versions. */
export async function movedFrom(
  deps: Deps,
  project: string,
  shown: readonly Version[],
  { screen, state, ...stored }: Stored & { screen: string; state?: string | undefined },
): Promise<Place[]> {
  const places: Place[] = [];
  for (const version of shown) {
    const claims = (await claimsAt(deps, project, version, stored)).filter(
      (c) => c.to.screen === screen && (state === undefined || c.to.state === state),
    );
    const same = await findings(
      deps,
      project,
      claims.flatMap((c) => c.could.flatMap((x) => x.names ?? [])),
    );
    places.push(...claims.flatMap((claim) => carried(claim, same)?.from ?? []));
  }
  return [...new Map(places.map((p) => [stateKey(p.screen, p.state), p])).values()];
}
