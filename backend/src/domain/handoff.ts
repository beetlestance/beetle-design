/* A handoff (D6): one named version of a design for whoever builds it, as `handoff.json` says it.
   People approve a screen's states at a version, so each screen says whether those approvals still
   hold here; it is approved only when every state is.
   Pure: the caller reads the version, the versions approved, the decisions and the comments. */
import { folderStates, writtenAt } from '@beetle-design/contracts/folders';
import { targetOf } from '@beetle-design/contracts/links';
import {
  fingerprint,
  historyOf,
  type DesignComment,
  type DesignFile,
  type DesignHandoffResponse,
  type DesignSorted,
  type DesignStates,
} from '@beetle-design/contracts';
import { componentFile, fieldSchema, screenStandings, spotOf, stateKey, type StateDecision } from './design-review.js';
import { notesOf } from './handoff-notes.js';
import { actorsOf, flowsOf } from './links.js';
import { isPerson } from './review-status.js';
import { changedFor, partsOf, whyNotLoading, type Files, type Parts } from './handoff-parts.js';
import { motionsOf } from './motions.js';
import { isOwnProjectId } from './project.js';

export type HandoffData = DesignHandoffResponse;
export type HandoffScreen = HandoffData['screens'][number];

export interface NamedVersion {
  id: string;
  seq: number;
  name: string;
}

export interface HandoffSource {
  project: { id: string; name: string };
  version: NamedVersion;
  files: Files;
  /** Every named version of the design, by id. */
  names: ReadonlyMap<string, NamedVersion>;
  /** The states, as `screen/state`, whose approval does not carry to this version
      (application/carried-approvals.ts). */
  lapsed: ReadonlySet<string>;
  /** The files of each version a state is approved at. */
  approved: ReadonlyMap<string, Files>;
  comments: readonly DesignComment[];
  decisions: readonly StateDecision[];
  sorted: readonly DesignSorted[];
  /** Include the screens that are not approved. */
  all: boolean;
  /** Where people open the viewer, and where programs send uploads. */
  viewer: string;
  programs: string;
}

export const handoffLimits = { comments: 500 } as const;

export const parsed = <T>(files: Files, path: string) => JSON.parse(files.get(path) ?? 'null') as T;

/** "task-detail" as "Task detail", as the viewer titles it. */
function titleOf(id: string): string {
  const words = id.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A file as the design has it, of one of these versions. */
function writtenPath(path: string, screen: string, versions: readonly Files[]): string {
  const states = versions.some((files) => folderStates(files, screen) !== undefined);
  if (path === 'states.json' && states) return `screens/${screen}/states.json`;
  return versions.map((files) => writtenAt(files, path).path).find((found) => found !== path) ?? path;
}

type Status = Pick<HandoffScreen, 'status' | 'at' | 'changed'>;

/** The screen's approvals, each with the named version it was made at, oldest version first. */
function approvalsOf(source: HandoffSource, screen: string, states: Record<string, string> | undefined) {
  return source.decisions
    .filter((d) => d.screen === screen && states?.[d.state] === 'approved')
    .map((d) => ({ key: stateKey(screen, d.state), at: source.names.get(d.version) }))
    .sort((a, b) => (a.at?.seq ?? 0) - (b.at?.seq ?? 0));
}

/** A screen with no comment waiting, from its approvals; `all` when every state is approved. */
function approvalStatus(
  source: HandoffSource,
  { screen, all, parts }: { screen: string; all: boolean; parts: Parts },
  approvals: ReturnType<typeof approvalsOf>,
): Status {
  const changed = approvals.find((a) => source.lapsed.has(a.key))?.at;
  if (changed) {
    const before = source.approved.get(changed.id);
    const files = before ? changedFor(screen, before, source.files, parts) : [];
    const named = [...new Set(files.map((path) => writtenPath(path, screen, [source.files, before ?? source.files])))];
    return { status: 'changed', at: changed.name, changed: named };
  }
  const newest = approvals.at(-1)?.at;
  if (newest && newest.seq > source.version.seq) return { status: 'later', at: newest.name };
  const named = approvals.every((a) => a.at !== undefined);
  return all && newest && named ? { status: 'approved', at: newest.name } : { status: 'undecided' };
}

function statusOf(source: HandoffSource, screen: string, states: string[], parts: Parts): Status {
  const stands = screenStandings(new Map([[screen, states]]), source.comments, source.decisions);
  const status = stands.statuses[screen] ?? 'undecided';
  if (status === 'changes' || status === 'fixed') return { status };
  const approvals = approvalsOf(source, screen, stands.stateStatuses[screen]);
  return approvalStatus(source, { screen, all: status === 'approved', parts }, approvals);
}

function statesOf(screen: string, states: DesignStates['screens'][string]['states'], parts: Parts) {
  return states.map(({ id, start }): HandoffScreen['states'][number] => {
    const reason = whyNotLoading(parts, start?.open);
    return {
      id,
      case: `${screen}.${id}`,
      ...(start && { opens: start.open }),
      ...(reason !== undefined && { doesNotLoad: reason }),
    };
  });
}

/** Every screen of the version, with the components it places. */
function screensOf(source: HandoffSource) {
  const { screens } = parsed<DesignStates>(source.files, 'states.json');
  return Object.entries(screens).map(([id, { profiles, states }]) => {
    const parts = partsOf(source.files, id);
    const screen: HandoffScreen = {
      id,
      title: titleOf(id),
      file: `design/screens/${id}${folderStates(source.files, id) ? '/index.html' : '.html'}`,
      ...statusOf(
        source,
        id,
        states.map((s) => s.id),
        parts,
      ),
      profiles,
      states: statesOf(id, states, parts),
    };
    return { screen, parts };
  });
}

const enc = encodeURIComponent;
const pageOf = ({ viewer, project }: HandoffSource) => `${viewer}/projects/${enc(project.id)}/design/screens`;

/** What a link adds to open a comment on a component or on the Stylesheet. */
function offScreenQuery({ component, style }: DesignComment): Record<string, string> {
  if (style) return { list: 'stylesheet', style: style.page };
  return component === undefined ? {} : { list: 'components', component };
}

/** What was done with a comment, by a person or an agent but without saying who. */
function historyListed(source: HandoffSource, c: DesignComment) {
  const history = historyOf<Step>(c).map(({ kind, at, by, text, version }) => ({
    kind,
    ...(by !== undefined && { from: isPerson(by) ? ('person' as const) : ('agent' as const) }),
    at,
    ...(text !== undefined && { text }),
    ...(version !== undefined && { fixedIn: source.names.get(version)?.name ?? null }),
  }));
  return history.length > 0 ? { history } : {};
}

type Step = NonNullable<DesignComment['history']>[number];

/** The element listed. A list's row is kept while the comment is on the element it was made on. */
function elementListed(c: DesignComment, { screen, element }: ReturnType<typeof spotOf>) {
  const stays = screen === c.screen && element.file === c.element.file && element.id === c.element.id;
  const { row } = c.element;
  return { file: element.file, id: element.id, ...(stays && row && { row }) };
}

/** The screen and state a comment is on; neither for one on a component of a design without screens. */
const onState = ({ screen, state }: { screen?: string | undefined; state?: string | undefined }) =>
  screen !== undefined && state !== undefined ? { screen, state } : undefined;

/** What an open or fixed comment has beyond that: a fix not yet confirmed, and the move it is about. */
const fixListed = (source: HandoffSource, c: DesignComment) => ({
  ...(c.status === 'fixed' && c.resolution && { fixedIn: source.names.get(c.resolution.version)?.name ?? null }),
  ...(c.move && { move: c.move }),
});

/** A comment as the handoff lists it: where it is now, with a link that opens it there. */
function listedComment(source: HandoffSource, c: DesignComment, n: number): HandoffData['comments'][number] {
  const nameOf = (id: string) => source.names.get(id)?.name ?? null;
  const { skin, viewport, profile, browser } = c.look;
  const spot = spotOf(c);
  const { screen, state } = spot;
  const place = onState(spot);
  const version = c.resolution?.place ? c.resolution.version : c.version;
  const at = { version, ...(state !== undefined && { state }), skin, vp: viewport, profile, panel: 'comments' };
  const query = new URLSearchParams({ ...at, comment: c.id, ...offScreenQuery(c) }).toString();
  const link = `${pageOf(source)}${screen === undefined ? '' : `/${screen}`}?${query}`;
  return {
    n,
    id: c.id,
    ...place,
    ...(c.component !== undefined && { component: c.component }),
    ...(c.variant !== undefined && { variant: c.variant }),
    ...(c.style && { style: c.style }),
    madeOn: nameOf(c.version),
    element: elementListed(c, spot),
    look: { skin, viewport, profile, ...(browser !== undefined && { browser }) },
    status: c.status as 'open' | 'reopened' | 'fixed',
    ...fixListed(source, c),
    text: c.text,
    ...historyListed(source, c),
    link,
  };
}

/** What is not resolved on these screens, on the components they place and on the Stylesheet, oldest first, without who
    wrote it. */
function commentsOf(source: HandoffSource, screens: ReadonlySet<string>, components: ReadonlySet<string>) {
  const here = (c: DesignComment) => {
    if (c.style) return true;
    return c.component === undefined ? screens.has(spotOf(c).screen ?? '') : components.has(componentFile(c.component));
  };
  const left = source.comments.filter((c) => c.status !== 'resolved' && here(c));
  const listed = left.slice(0, handoffLimits.comments).map((c, i) => listedComment(source, c, i + 1));
  return { comments: listed, moreComments: left.length - listed.length };
}

/** What people sorted, as far as it still holds: the field's schema is the same and a bug's comment is
    not resolved. A drawing's answer names its browser; what cannot happen is about the product. */
function limitsOf(source: HandoffSource, screens: ReadonlySet<string>): HandoffData['knownLimits'] {
  const schema = parsed<unknown>(source.files, 'content.schema.json');
  const resolved = new Set(source.comments.filter((c) => c.status === 'resolved').map((c) => c.id));
  const holds = ({ field, schema: kept }: { field: string; schema: string }) => {
    const now = fieldSchema(schema, field);
    return now !== undefined && fingerprint(now) === kept;
  };
  const open = (entry: DesignSorted) => entry.comment === undefined || !resolved.has(entry.comment);
  return source.sorted
    .filter((entry) => screens.has(entry.screen) && open(entry))
    .flatMap((entry) => limitsFor(entry, [entry, ...(entry.also ?? [])].filter(holds)));
}

/** One line for each field the answer still holds for; the limit is of the field it names. */
function limitsFor(entry: DesignSorted, fields: { field: string }[]): HandoffData['knownLimits'] {
  const { screen, choice, says, limit, browser, comment } = entry;
  return fields.map(({ field }) => ({
    screen,
    field,
    choice,
    says,
    ...(limit && field === entry.field && { limit }),
    ...(choice !== 'never' && browser !== undefined && { browser }),
    ...(comment !== undefined && { comment }),
  }));
}

export interface HandoffParts {
  data: Omit<HandoffData, 'files'>;
  /** The components the included screens place. */
  components: Set<string>;
}

/** Whether a written place is on an included screen. */
const within = (ids: ReadonlySet<string>) => (written: string) => ids.has(targetOf(written)?.screen ?? '');

/** The flows that start and end on an included screen. */
function flowsWithin(files: Parameters<typeof flowsOf>[0], ids: ReadonlySet<string>) {
  const has = within(ids);
  return flowsOf(files).filter((flow) => has(flow.start) && (flow.ends === undefined || has(flow.ends)));
}

/** The actors that start on an included screen, with what stays within the handoff. */
function actorsWithin(files: Parameters<typeof actorsOf>[0], ids: ReadonlySet<string>) {
  const has = within(ids);
  return actorsOf(files)
    .filter((actor) => has(actor.start))
    .map(({ sees = [], instead = {}, ...actor }) => ({
      ...actor,
      sees: sees.filter((place) => ids.has(place.split('.')[0] ?? '')),
      instead: Object.fromEntries(Object.entries(instead).filter(([from, to]) => has(from) && has(to as string))),
    }));
}

export function handoffOf(source: HandoffSource): HandoffParts {
  const { project, version, all } = source;
  const design = parsed<DesignFile>(source.files, 'design.json');
  const read = screensOf(source);
  const included = read.filter(({ screen }) => all || screen.status === 'approved');
  const left = read.filter((r) => !included.includes(r)).map((r) => r.screen);
  const ids = new Set(included.map((r) => r.screen.id));
  const look = 'state={state}&skin={skin}&vp={viewport}&profile={profile}';
  // A design without screens is handed off for its tokens, components and assets, all of them.
  const components = new Set(
    read.length === 0
      ? [...source.files.keys()].filter((path) => path.startsWith('components/'))
      : included.flatMap(({ parts }) => [...parts.components]),
  );
  return {
    components,
    data: {
      format: 1,
      project,
      version: { id: version.id, name: version.name },
      includes: all ? 'all' : 'approved',
      skins: design.skins,
      viewports: design.viewports,
      profiles: design.profiles,
      screens: included.map((r) => r.screen),
      leftOut: left.map(({ id, title, status, at, changed }) => ({
        ...{ id, title, status },
        ...(at !== undefined && { at }),
        ...(changed && { changed }),
      })),
      preview: `preview.html#screen={screen}&${look}&bare=1`,
      view: `${pageOf(source)}/{screen}?version=${version.id}&${look}`,
      // The installation's own sample takes no uploads.
      ...(!isOwnProjectId(project.id) && {
        upload: `${source.programs}/api/v1/imports/bundle?project=${enc(project.id)}&design=${version.name}`,
      }),
      knownLimits: limitsOf(source, ids),
      notes: notesOf(source.files, included),
      motions: motionsOf(source.files),
      flows: flowsWithin(source.files, ids),
      actors: actorsWithin(source.files, ids),
      ...commentsOf(source, ids, components),
    },
  };
}
