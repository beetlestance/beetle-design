/* What comment export reads of a design: what its comments are grouped by and in which order, the
   theme and viewport names, and the link to a comment in the version it was made on. Pure. */
import type { DesignComment } from '@beetle-design/contracts';
import type { ExportItem, ExportLinks, ReportSide } from './comment-export.js';

/** A screen's state, a component or a Stylesheet page. Ids hold no `.` or `:`, so the key splits. */
export const designCase = ({ screen, state, component, style }: DesignComment): string => {
  if (style) return `stylesheet:${style.page}`;
  return component === undefined ? `${screen}.${state}` : `component:${component}`;
};

function headingOf(caseId: string): string {
  const [kind = '', name] = caseId.split(':');
  if (name === undefined) {
    const [screen = '', state = ''] = caseId.split('.');
    return `\`${screen}\` · \`${state}\``;
  }
  if (kind === 'component') return `Component \`${name}\``;
  return `Stylesheet: ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

/** The app's own link to a design comment: its screen, and over it its component or Stylesheet page,
    in the look it was made in. A direction's opens on its variant, which is read at its head. */
function linkOf(item: ExportItem, links: ExportLinks, direction: string | undefined): string | undefined {
  const { at } = item;
  if (!at) return undefined;
  const [kind, name] = item.case.split(':');
  const query = new URLSearchParams(direction === undefined ? { version: item.revision.id } : { direction });
  query.set('profile', at.profile);
  query.set('skin', at.skin);
  query.set('vp', at.viewport);
  if (at.state !== undefined) query.set('state', at.state);
  query.set('comment', item.id);
  query.set('panel', 'comments');
  if (direction === undefined && name !== undefined) {
    query.set('list', kind === 'component' ? 'components' : 'stylesheet');
    query.set(kind === 'component' ? 'component' : 'style', name);
  }
  const project = encodeURIComponent(links.project);
  return `${links.origin}/projects/${project}/design/screens${at.screen === undefined ? '' : `/${encodeURIComponent(at.screen)}`}?${query.toString()}`;
}

/** Versions are told apart by name, so that a draft's checkpoints are one version, as the version
    menu has them. */
export const designSide = (links: ExportLinks, direction: string | undefined): ReportSide => ({
  noun: direction === undefined ? 'version' : 'variant',
  same: (revision) => revision.label,
  heading: headingOf,
  link: (item) => linkOf(item, links, direction),
});

type Entry = Record<string, unknown>;

const object = (value: unknown): Entry => (typeof value === 'object' && value !== null ? (value as Entry) : {});

function parsed(text: string | undefined): Entry {
  try {
    return object(JSON.parse(text ?? 'null'));
  } catch {
    return {};
  }
}

/** The screens in the design's order, each group's brought to where its first stands (as every view
    lists them), then each screen's states. */
function statesInOrder(statesJson: string | undefined): string[] {
  const screens = Object.entries(object(parsed(statesJson).screens));
  const groups = screens.map(([id, screen]) => String(object(screen).group ?? id));
  return screens
    .map(([id, screen], at) => ({ id, screen: object(screen), at: groups.indexOf(groups[at] ?? id) }))
    .sort((a, b) => a.at - b.at)
    .flatMap(({ id, screen }) =>
      (Array.isArray(screen.states) ? screen.states : []).map((state) => `${id}.${String(object(state).id)}`),
    );
}

function labelsOf(list: unknown): Map<string, string> {
  const entries = Array.isArray(list) ? list.map(object) : [];
  return new Map(
    entries.flatMap(({ id, label }): [string, string][] =>
      typeof id === 'string' && typeof label === 'string' && label ? [[id, label]] : [],
    ),
  );
}

export interface DesignPlaces {
  /** `screen.state` keys in the design's order. */
  caseOrder: string[];
  skins: ReadonlyMap<string, string>;
  viewports: ReadonlyMap<string, string>;
}

/** Read defensively, as a revision's manifest is: a missing name is its id, never a failure. */
export function designPlaces(files: ReadonlyMap<string, string>): DesignPlaces {
  const design = parsed(files.get('design.json'));
  return {
    caseOrder: statesInOrder(files.get('states.json')),
    skins: labelsOf(design.skins),
    viewports: labelsOf(design.viewports),
  };
}

/** A version's name, else the draft it belongs to: `v4 draft` after v3. */
export function versionName(
  version: { seq: number; name: string | null },
  named: readonly { seq: number; name: string }[],
): string {
  if (version.name !== null) return version.name;
  const before = named.findLast((n) => n.seq < version.seq);
  return `v${before ? Number(before.name.slice(1)) + 1 : 1} draft`;
}
