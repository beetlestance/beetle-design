/* How a project's two sides pair: a case of the implementation with a screen and state of the
   design, and their skins and viewports. An id says its pair; what an Admin corrected wins. */
import type { SidesResponse } from '@beetle-design/contracts';
import { stateName, titleOf, type Design, type ScreenDef } from '../design/model.js';
import type { Case, ReviewModel } from '../review/model.js';

export type Correction = SidesResponse['pairs'][number];
export type PairKind = Correction['kind'];

/** A design state, a case, or both when they pair. */
export interface Unit {
  /** The case's id, or `screen/state` when no case has it. */
  key: string;
  /** Its name within its screen. */
  title: string;
  /** Its name with its screen's: "Inbox · default". */
  name: string;
  /** `screen/state` in the design; undefined when the design does not have it. */
  ref: string | undefined;
  /** Undefined when it is not implemented. */
  item: Case | undefined;
}

export interface Group {
  id: string;
  title: string;
  /** The design has this screen. */
  designed: boolean;
  units: Unit[];
}

/** How a case found its pair: its own id, or an Admin. */
export type How = 'id' | 'corrected';

/** Skins or viewports: the other side's id for one, undefined when it has none. */
export interface Axis {
  toDesign: (implementation: string) => string | undefined;
  toImplementation: (design: string) => string | undefined;
  corrected: (implementation: string) => boolean;
}

export interface Pairing {
  /** The design's screens in order, then the cases it has no screen for. */
  groups: Group[];
  /** `screen/state` for a case, undefined when it is not in the design. */
  refOf: (caseId: string) => string | undefined;
  howOf: (caseId: string) => How | undefined;
  /** The cases an Admin paired elsewhere that would otherwise pair with this `screen/state`. */
  heldFrom: (ref: string) => Case[];
  /** The unit a link names, by case id or `screen/state`. */
  unitOf: (key: string) => Unit | undefined;
  groupOf: (key: string) => Group | undefined;
  skins: Axis;
  viewports: Axis;
}

const plain = (id: string) =>
  id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const refsOf = (screens: readonly ScreenDef[]) =>
  screens.flatMap((s) => s.states.map((state) => ({ ref: `${s.id}/${state.id}`, screen: s, state })));

type Ref = ReturnType<typeof refsOf>[number];

/** `screen.state`, `screen:state` or `screen--state`. */
const exactly = (refs: Ref[]) =>
  new Map(refs.flatMap(({ ref, screen, state }) => ['.', ':', '--'].map((s) => [screen.id + s + state.id, ref])));

/** The same words however they are joined, and a screen's own id for its default state; words two
    states share name neither. */
function loosely(refs: Ref[]): Map<string, string> {
  const found = new Map<string, string | undefined>();
  for (const { ref, screen, state } of refs)
    for (const words of [`${screen.id}-${state.id}`, ...(state.open === null ? [screen.id] : [])])
      found.set(plain(words), found.has(plain(words)) ? undefined : ref);
  return new Map([...found].flatMap(([words, ref]) => (ref === undefined ? [] : [[words, ref]])));
}

/** Every case's design state. A loose match gives way to a case that already has the state. */
function matchCases(cases: readonly Case[], refs: Ref[], corrections: Map<string, string | null>) {
  const known = new Set(refs.map((r) => r.ref));
  const exact = exactly(refs);
  const loose = loosely(refs);
  const paired = new Map<string, { ref: string | undefined; how: How }>();
  for (const { id } of cases) {
    const chosen = corrections.get(id);
    if (chosen !== undefined)
      paired.set(id, { ref: chosen !== null && known.has(chosen) ? chosen : undefined, how: 'corrected' });
    else if (exact.has(id)) paired.set(id, { ref: exact.get(id), how: 'id' });
  }
  const taken = new Set([...paired.values()].map((p) => p.ref));
  for (const { id } of cases) {
    const ref = paired.has(id) ? undefined : loose.get(plain(id));
    if (ref === undefined || taken.has(ref)) continue;
    paired.set(id, { ref, how: 'id' });
    taken.add(ref);
  }
  return paired;
}

/** The cases a correction keeps from `ref`: without it, their ids would pair them there. */
function heldOf(cases: readonly Case[], refs: Ref[], corrections: Map<string, string | null>) {
  return (ref: string) =>
    cases.filter((item) => {
      if (!corrections.has(item.id) || corrections.get(item.id) === ref) return false;
      const without = new Map(corrections);
      without.delete(item.id);
      return matchCases(cases, refs, without).get(item.id)?.ref === ref;
    });
}

/** The design's states by `screen/state`, with their names: "Inbox · default". */
export const statesOf = (design: Design) =>
  design.screens.flatMap((s) =>
    s.states.map((state) => ({ id: `${s.id}/${state.id}`, label: `${s.title} · ${stateName(state.id)}` })),
  );

function axisOf(
  implementation: readonly { id: string }[],
  design: readonly { id: string }[],
  corrections: Map<string, string | null>,
): Axis {
  const known = new Map(design.map((d) => [d.id.toLowerCase(), d.id]));
  const pairs = new Map(
    implementation.map(({ id }): [string, string | undefined] => {
      const chosen = corrections.get(id);
      return [id, known.get((chosen === undefined ? id : (chosen ?? '')).toLowerCase())];
    }),
  );
  return {
    toDesign: (id) => pairs.get(id),
    toImplementation: (id) => implementation.find((i) => pairs.get(i.id) === id)?.id,
    corrected: (id) => corrections.has(id),
  };
}

/** Where a case the design does not have is listed: the part of its id before the state, else its section. */
function placeOf(item: Case): { id: string; title: string; unit: string } {
  const at = /^(.+?)(?:\.|:|--)(.+)$/.exec(item.id);
  if (!at?.[1] || !at[2]) return { id: plain(item.section) || 'other', title: item.section, unit: item.title };
  return { id: plain(at[1]), title: titleOf(plain(at[1])), unit: stateName(plain(at[2])) };
}

/** A design screen's units: its states in order, each with the cases that have it, or with none. */
function designedGroup(screen: ScreenDef, byRef: ReadonlyMap<string, Case[]>): Group {
  const units = screen.states.flatMap((state): Unit[] => {
    const ref = `${screen.id}/${state.id}`;
    const items = byRef.get(ref) ?? [];
    const unit = (title: string, item: Case | undefined): Unit => {
      return { key: item?.id ?? ref, title, name: `${screen.title} · ${title}`, ref, item };
    };
    const title = stateName(state.id);
    if (items.length < 2) return [unit(title, items[0])];
    return items.map((item) => unit(`${title} (${item.id})`, item));
  });
  return { id: screen.id, title: screen.title, designed: true, units };
}

function groupsOf(screens: readonly ScreenDef[], cases: readonly Case[], refOf: Pairing['refOf']): Group[] {
  const byRef = new Map<string, Case[]>();
  const rest: Case[] = [];
  for (const item of cases) {
    const ref = refOf(item.id);
    if (ref === undefined) rest.push(item);
    else byRef.set(ref, [...(byRef.get(ref) ?? []), item]);
  }
  const groups = new Map(screens.map((s) => [s.id, designedGroup(s, byRef)]));
  for (const item of rest) {
    const { id, title, unit } = placeOf(item);
    const group = groups.get(id) ?? { id, title, designed: false, units: [] };
    groups.set(id, group);
    group.units.push({ key: item.id, title: unit, name: `${group.title} · ${unit}`, ref: undefined, item });
  }
  return [...groups.values()];
}

/** Every unit by its key, and by its `screen/state`. */
function indexOf(groups: readonly Group[]) {
  const units = new Map<string, { unit: Unit; group: Group }>();
  for (const group of groups)
    for (const unit of group.units) {
      units.set(unit.key, { unit, group });
      if (unit.ref !== undefined && !units.has(unit.ref)) units.set(unit.ref, { unit, group });
    }
  return units;
}

export function pairSides(design: Design, model: ReviewModel, corrections: readonly Correction[]): Pairing {
  const chosen = (kind: PairKind) =>
    new Map(corrections.filter((c) => c.kind === kind).map((c) => [c.implementation, c.design]));
  const refs = refsOf(design.screens);
  const cases = chosen('case');
  const paired = matchCases(model.cases, refs, cases);
  const refOf = (caseId: string) => paired.get(caseId)?.ref;
  const groups = groupsOf(design.screens, model.cases, refOf);
  const units = indexOf(groups);
  return {
    groups,
    refOf,
    howOf: (caseId) => paired.get(caseId)?.how,
    heldFrom: heldOf(model.cases, refs, cases),
    unitOf: (key) => units.get(key)?.unit,
    groupOf: (key) => units.get(key)?.group,
    skins: axisOf(model.skins, design.file.skins, chosen('skin')),
    viewports: axisOf(model.viewports, design.file.viewports, chosen('viewport')),
  };
}
