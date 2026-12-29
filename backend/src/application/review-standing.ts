/* What a version a page shows says of a design's review: which approvals hold there, and which
   comments have no place in it (design-review.ts answers with it). */
import { flatOf } from '@beetle-design/contracts/folders';
import type {
  DesignComment,
  DesignInteractionApproval,
  DesignPartApproval,
  DesignReviewResponse,
} from '@beetle-design/contracts';
import { missingIn, screenStandings, screenStatesIn, stateKey } from '../domain/design-review.js';
import { elementsOf } from '../domain/design-html.js';
import { partsOf } from '../domain/handoff-parts.js';
import { newMemo } from '../domain/screen-differs.js';
import { styleHeld } from '../domain/style-comments.js';
import type { Outcome } from '../domain/upload.js';
import type { DesignVersion } from '../ports/design-store.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';
import type { CarryDeps } from './carried-approvals.js';
import { readFiles, type Place, type WorkspaceDeps } from './direction-files.js';
import { doesAt, interactionStands } from './interaction-approvals.js';
import { mixedChanges } from './mixed-changes.js';
import { approvalsAt, type Approvals } from './moved-approvals.js';
import { partStands } from './part-approvals.js';
import { stateDecisions } from './state-decisions.js';

type StandingDeps = WorkspaceDeps & CarryDeps & Parameters<typeof stateDecisions>[0];

/* Element ids by a file's hash: a file never changes, and the panel asks every few seconds. */
const elementIds = boundedCache<string, ReadonlySet<string>>(
  megabytes(4),
  (ids, key) => entryBytes(key) + 60 * ids.size,
);

function idsIn({ files, texts, where }: Pick<Parameters<typeof goneFrom>[1], 'files' | 'texts' | 'where'>) {
  return (path: string): ReadonlySet<string> => {
    const text = texts.get(path);
    if (text === undefined) return new Set();
    // A screen kept as a folder is no one file: it is known by its version.
    const key = files.find((f) => f.path === path)?.sha256 ?? `${where}|${path}`;
    const cached = elementIds.get(key);
    if (cached) return cached;
    // Copied: an id cut out of the file would keep the file's whole text for as long as it is kept.
    const ids = new Set(elementsOf(text).flatMap((e) => (e.id === undefined ? [] : [Buffer.from(e.id).toString()])));
    elementIds.set(key, ids);
    return ids;
  };
}

/* What a screen of a version draws by address: a version never changes, and finding it walks the
   screen and every component it places. */
const addresses = boundedCache<string, ReadonlySet<string>>(megabytes(4), (drawn, key) =>
  [...drawn].reduce((sum, address) => sum + 60 + address.length, entryBytes(key)),
);

/** What each screen draws by address, read when a comment first asks; `at` names the version. */
function addressesIn(files: ReadonlyMap<string, string>, at: string) {
  // The screens place the same components: each file is parsed once for all of them.
  const parse = newMemo().elements;
  return (screen: string): ReadonlySet<string> => {
    const key = `${at}|${screen}`;
    const known = addresses.get(key);
    if (known) return known;
    // Copied, as ids are above.
    const drawn = new Set(
      [...partsOf(files, screen, parse).addresses.keys()].map((address) => Buffer.from(address).toString()),
    );
    addresses.set(key, drawn);
    return drawn;
  };
}

type Standing = Pick<
  DesignReviewResponse,
  'statuses' | 'stateStatuses' | 'lapsed' | 'lapsedStates' | 'parts' | 'partChanges' | 'mixedChanges' | 'interactions'
> & {
  /** The approvals that came along with states that moved. */
  moved: Approvals['moved'];
};

type Stored = Pick<DesignReviewResponse, 'comments' | 'decisions'> & {
  parts: readonly DesignPartApproval[];
  interactions: readonly DesignInteractionApproval[];
};

/** The comments whose place the version does not have. */
function goneFrom(
  comments: readonly DesignComment[],
  {
    files,
    texts,
    screens,
    where,
  }: {
    files: readonly { path: string; sha256: string }[];
    texts: ReadonlyMap<string, string>;
    screens: Set<string>;
    where: string;
  },
) {
  const places = {
    elements: idsIn({ files, texts, where }),
    drawn: addressesIn(texts, where),
    styled: styleHeld(texts),
  };
  return comments.flatMap((c) => {
    const missing = missingIn(screens, places, c);
    return missing ? [{ comment: c.id, missing }] : [];
  });
}

/** What a version says of the comments: where each screen stands, and those no screen shows. */
async function standingAt(
  deps: StandingDeps,
  at: Place,
  { version, review }: { version: string; review: Stored },
): Promise<Outcome<Standing & Pick<DesignReviewResponse, 'gone'>>> {
  const read = await readFiles(deps, at, version);
  if (!read.ok) return read;
  const { files } = read.value;
  const texts = flatOf(new Map(files.map((f) => [f.path, f.text])));
  const screens = new Set(screenStatesIn(texts.get('states.json')).keys());
  const where = `${at.project}|${at.direction ?? ''}|${read.value.version.id}`;
  const gone = goneFrom(review.comments, { files, texts, screens, where });
  return { ok: true, value: { gone, ...(await standing(deps, at, review, read.value.version)) } };
}

/** What the version a page shows says: approvals stand, and comments have their place, as they do
    there. One that is not there is answered as the head. */
export async function standingShown(
  deps: StandingDeps,
  at: Place,
  basis: { head: string; review: Stored },
  version: string | undefined,
) {
  const answer = async (id: string) => {
    const found = await standingAt(deps, at, { version: id, review: basis.review });
    return found.ok ? { ok: true as const, value: { ...found.value, answeredAt: id } } : found;
  };
  const asked = version === undefined ? undefined : await answer(version);
  return asked?.ok ? asked : answer(basis.head);
}

/** Each screen's and state's status at a version: an approval that does not carry there counts for
    nothing. */
async function standing(deps: StandingDeps, at: Place, review: Stored, version: DesignVersion): Promise<Standing> {
  const read = await readFiles(deps, at, version.id);
  const texts = flatOf(new Map(read.ok ? read.value.files.map((f) => [f.path, f.text]) : []));
  const screens = screenStatesIn(texts.get('states.json'));
  // A direction takes no decision.
  const decisions = at.direction === undefined ? await stateDecisions(deps, at.project, review.decisions) : [];
  const stored = { comments: review.comments, parts: review.parts };
  const approvals = await approvalsAt(deps, at.project, version, { ...stored, decisions });
  // A direction takes no approval.
  const parts =
    at.direction === undefined
      ? await partStands(deps, at.project, version.id, { approvals: review.parts, comments: review.comments })
      : [];
  const { lapsed, moved, unasked, partChanges } = approvals;
  const holding = approvals.decisions.filter((d) => !lapsed.has(stateKey(d.screen, d.state)));
  const lapsedStates = Object.fromEntries(
    [...screens].flatMap(([screen, states]) => {
      const again = (key: string) => lapsed.has(key) && !unasked.has(key);
      const out = states.filter((state) => again(stateKey(screen, state)));
      return out.length ? [[screen, out]] : [];
    }),
  );
  // A direction takes no approval, and without one there is nothing to work out.
  const approved = at.direction === undefined ? review.interactions : [];
  const interactions =
    approved.length > 0 ? interactionStands(doesAt(`${at.project}|${version.id}`, texts), approved) : [];
  return {
    ...screenStandings(screens, review.comments, holding),
    lapsed: Object.keys(lapsedStates).sort(),
    lapsedStates,
    moved,
    parts,
    interactions,
    partChanges,
    mixedChanges: await mixedChanges(deps, at.project, version.id, {
      decisions: approvals.decisions,
      lapsedStates,
      partChanges,
    }),
  };
}
