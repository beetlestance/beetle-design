/* Links between the two sides, keeping the place: the same view, and in Review the same state,
   skin and viewport. `wanted=<skin>,<viewport>` names a combination, in the design's ids, that
   has no screenshot. */
import { findingsPath, coveragePath, designPath, screenPath, withQuery, type Change } from '../design/view.js';
import { shotAt } from '../review/selection.js';
import type { Shot } from '../review/model.js';
import type { Sides } from './context.js';

export type SideView = 'review' | 'matrix' | 'findings' | 'coverage';

export const WANTED_PARAM = 'wanted';
/** Compare with design: `with=beside`, `swipe` or `opacity`. */
export const WITH_PARAM = 'with';
/** What belongs to one look in Review, and is left behind when a view or a case opens. */
export const LEFT_BEHIND: Change = { [WANTED_PARAM]: undefined, [WITH_PARAM]: undefined };

const KEPT = ['version', 'revision', 'profile'];

function kept(params: URLSearchParams, change: Change): string {
  const query = withQuery(new URLSearchParams([...params].filter(([k]) => KEPT.includes(k))), change).toString();
  return query ? `?${query}` : '';
}

export const reviewPath = (project: string) => `/projects/${encodeURIComponent(project)}/review`;

/** A state of the design, or a case it does not have, with the skin and viewport looked at. */
export interface DesignPlace {
  key: string;
  skin?: string | undefined;
  viewport?: string | undefined;
}

/** The query that shows a place in the implementation's Review. */
export function implementationQuery(sides: Sides, place: DesignPlace): Change {
  const { pairing, model } = sides;
  const item = pairing?.unitOf(place.key)?.item;
  const wanted = place.skin && place.viewport ? `${place.skin},${place.viewport}` : undefined;
  if (!item) return { case: place.key, [WANTED_PARAM]: wanted };
  const shot = wanted && model ? shotFor(sides, item.id, wanted) : undefined;
  return { case: item.id, shot: shot?.id, [WANTED_PARAM]: shot ? undefined : wanted };
}

/** The case's screenshot in a skin and viewport named by the design's ids. */
export function shotFor(sides: Sides, caseId: string, wanted: string): Shot | undefined {
  const [skin = '', viewport = ''] = wanted.split(',');
  const { pairing, model } = sides;
  const first = model?.shotsOf(caseId)[0];
  if (!pairing || !model || !first) return undefined;
  const at = [pairing.skins.toImplementation(skin), pairing.viewports.toImplementation(viewport)] as const;
  if (at[0] === undefined || at[1] === undefined) return undefined;
  const base = model.shotsOf(caseId).find((s) => s.variant === '') ?? first;
  return shotAt(model, base, at[0], at[1]);
}

export function toImplementation(sides: Sides, view: SideView, params: URLSearchParams, place?: DesignPlace): string {
  const at = view === 'review' && place ? implementationQuery(sides, place) : {};
  return reviewPath(sides.project) + kept(params, { ...at, view: view === 'review' ? undefined : view });
}

const PATHS = { matrix: designPath, findings: findingsPath, coverage: coveragePath };

/** What the implementation's Review shows: a case (or an absent `screen/state`) and its screenshot. */
export interface CasePlace {
  key: string;
  shot?: Shot | undefined;
  /** The combination asked for that has no screenshot. */
  wanted?: string | undefined;
}

function lookedAt({ pairing }: Sides, { shot, wanted }: CasePlace): Change {
  const [skin, vp] = wanted?.split(',') ?? [];
  return {
    skin: shot ? pairing?.skins.toDesign(shot.skin) : skin,
    vp: shot ? pairing?.viewports.toDesign(shot.viewport) : vp,
  };
}

/** The design's screen for a place, and what its link names there: a state, or a case it lacks. */
function screenOf({ pairing }: Sides, { key }: CasePlace): { screen: string; at: Change } | undefined {
  const unit = pairing?.unitOf(key);
  const [screen = '', state] = (unit ? (unit.ref ?? '') : key).split('/');
  if (state !== undefined) return { screen, at: { state } };
  const group = unit && pairing?.groupOf(key);
  return group && { screen: group.id, at: { case: key } };
}

/** The entry screen's Review, or Matrix while the design is on its way. */
function entryOf({ project, design }: Sides): string {
  const entry = design?.screens.find((s) => s.id === design.file.entry) ?? design?.screens[0];
  return entry ? screenPath(project, entry.id) : designPath(project);
}

export function toDesign(sides: Sides, view: SideView, params: URLSearchParams, place?: CasePlace): string {
  if (view !== 'review') return PATHS[view](sides.project) + kept(params, {});
  const look = place ? lookedAt(sides, place) : {};
  const to = place && screenOf(sides, place);
  if (!to) return entryOf(sides) + kept(params, look);
  return screenPath(sides.project, to.screen) + kept(params, { ...look, ...to.at });
}
