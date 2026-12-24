/* A handoff (D6): one named version of a design for whoever builds it, as `handoff.json` says it.
   People approve a screen at a version, so each screen says whether that approval still holds here.
   Pure: the caller reads the version, the versions approved, the decisions and the comments. */
import {
  fingerprint,
  type DesignComment,
  type DesignDecision,
  type DesignFile,
  type DesignHandoffResponse,
  type DesignSorted,
  type DesignStates,
} from '@beetle-design/contracts';
import { fieldSchema } from './design-review.js';
import { partsOf, whyNotLoading, type Files, type Parts } from './handoff-parts.js';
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
  /** The files of each version a screen is approved at. */
  approved: ReadonlyMap<string, Files>;
  comments: readonly DesignComment[];
  decisions: readonly DesignDecision[];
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

/** What every screen is drawn with: any change to one of these may change any screen. */
const isShared = (path: string) =>
  ['design.json', 'tokens.json', 'content.schema.json'].includes(path) || /^(styles|fixtures)\//.test(path);

const stateEntry = (files: Files, screen: string) =>
  JSON.stringify(parsed<DesignStates>(files, 'states.json').screens[screen]);

/** The files that differ for this screen between the version approved and this one. */
function changedFor(screen: string, before: Files, now: Files, { components }: Parts): string[] {
  const uses = (path: string) => isShared(path) || path === `screens/${screen}.html` || components.has(path);
  const paths = [...new Set([...before.keys(), ...now.keys()])].filter(uses);
  const changed = paths.filter((path) => before.get(path) !== now.get(path));
  if (stateEntry(before, screen) !== stateEntry(now, screen)) changed.push('states.json');
  return changed.sort();
}

type Status = Pick<HandoffScreen, 'status' | 'at' | 'changed'>;

function statusOf(source: HandoffSource, screen: string, parts: Parts): Status {
  const decision = source.decisions.find((d) => d.screen === screen);
  const decided = decision && source.names.get(decision.version);
  if (!decided) return { status: 'undecided' };
  const at = decided.name;
  if (decision.decision === 'changes') return { status: 'changes', at };
  if (decided.seq > source.version.seq) return { status: 'later', at };
  if (decided.id === source.version.id) return { status: 'approved', at };
  const before = source.approved.get(decided.id);
  const changed = before ? changedFor(screen, before, source.files, parts) : [];
  return changed.length > 0 ? { status: 'changed', at, changed } : { status: 'approved', at };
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
      file: `design/screens/${id}.html`,
      ...statusOf(source, id, parts),
      profiles,
      states: statesOf(id, states, parts),
    };
    return { screen, parts };
  });
}

const enc = encodeURIComponent;
const pageOf = ({ viewer, project }: HandoffSource) => `${viewer}/projects/${enc(project.id)}/design/screens`;

/** What is not resolved on these screens, oldest first, without who wrote it. */
function commentsOf(source: HandoffSource, screens: ReadonlySet<string>) {
  const nameOf = (id: string) => source.names.get(id)?.name ?? null;
  const left = source.comments.filter((c) => c.status !== 'resolved' && screens.has(c.screen));
  const listed = left.slice(0, handoffLimits.comments).map((c, i): HandoffData['comments'][number] => {
    const { skin, viewport, profile, browser } = c.look;
    const at = { version: c.version, state: c.state, skin, vp: viewport, profile, panel: 'comments', comment: c.id };
    return {
      n: i + 1,
      id: c.id,
      screen: c.screen,
      state: c.state,
      madeOn: nameOf(c.version),
      element: { file: c.element.file, id: c.element.id },
      look: { skin, viewport, profile, ...(browser !== undefined && { browser }) },
      status: c.status as 'open' | 'reopened' | 'fixed',
      ...(c.status === 'fixed' && c.resolution && { fixedIn: nameOf(c.resolution.version) }),
      text: c.text,
      link: `${pageOf(source)}/${c.screen}?${new URLSearchParams(at).toString()}`,
    };
  });
  return { comments: listed, moreComments: left.length - listed.length };
}

/** What people sorted, as far as it still holds: the field's schema is the same and a bug's comment is
    not resolved. A drawing's answer names its browser; what cannot happen is about the product. */
function limitsOf(source: HandoffSource, screens: ReadonlySet<string>): HandoffData['knownLimits'] {
  const schema = parsed<unknown>(source.files, 'content.schema.json');
  const resolved = new Set(source.comments.filter((c) => c.status === 'resolved').map((c) => c.id));
  const holds = (entry: DesignSorted) => {
    const field = fieldSchema(schema, entry.field);
    const done = entry.comment !== undefined && resolved.has(entry.comment);
    return field !== undefined && fingerprint(field) === entry.schema && !done;
  };
  return source.sorted
    .filter((entry) => screens.has(entry.screen) && holds(entry))
    .map(({ screen, field, choice, says, limit, browser, comment }) => ({
      screen,
      field,
      choice,
      says,
      ...(limit && { limit }),
      ...(choice !== 'never' && browser !== undefined && { browser }),
      ...(comment !== undefined && { comment }),
    }));
}

export interface HandoffParts {
  data: Omit<HandoffData, 'files'>;
  /** The components the included screens place. */
  components: Set<string>;
}

export function handoffOf(source: HandoffSource): HandoffParts {
  const { project, version, all } = source;
  const design = parsed<DesignFile>(source.files, 'design.json');
  const read = screensOf(source);
  const included = read.filter(({ screen }) => all || screen.status === 'approved');
  const left = read.filter((r) => !included.includes(r)).map((r) => r.screen);
  const ids = new Set(included.map((r) => r.screen.id));
  const look = 'state={state}&skin={skin}&vp={viewport}&profile={profile}';
  return {
    components: new Set(included.flatMap(({ parts }) => [...parts.components])),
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
      ...commentsOf(source, ids),
    },
  };
}
