/* What the Directions screens are made of, from a design, its directions and the files of each.
   Pure. */
import type { DesignResponse } from '@beetle-design/contracts';
import { personOf } from '../../app/people.js';
import type { People } from '../../app/people.js';
import { titleOf, type Design, type ScreenDef, type StateDef } from '../design/model.js';
import type { ReadyWorkspace, Workspace } from '../design/workspace.js';
import type { Coverage } from '../design/useCoverage.js';
import type { Version } from '../design/versions.js';
import type { Direction } from './data.js';

const NO_COVERAGE: Coverage = { results: new Map(), combos: [], runner: null };

/** A direction as a design's views read one: its head is the only version, and its locks are its own. */
export function directionAnswer(answer: DesignResponse, direction: Direction, people?: People): DesignResponse {
  const head = direction.head as Version;
  return {
    project: answer.project,
    head,
    versions: [head],
    total: 1,
    editing: direction.editing,
    people: { ...answer.people, ...people },
  };
}

/** What a column, or the comments beside it, is given: a design's version or a direction's. */
export function columnWorkspace(
  project: string,
  answer: DesignResponse,
  design: Design,
  direction?: Direction,
): ReadyWorkspace {
  const version = (direction ? direction.head : answer.head) as Workspace['version'];
  return {
    project,
    answer,
    version,
    older: direction !== undefined && direction.state !== 'open',
    updated: false,
    design,
    problems: undefined,
    failed: false,
    coverage: NO_COVERAGE,
    direction,
  };
}

/** The design's screens, then those only a direction has. */
export function screenList(design: Design, directions: readonly Direction[]): { id: string; title: string }[] {
  const own = design.screens.map((s) => ({ id: s.id, title: s.title }));
  const added = [...new Set(directions.flatMap((d) => d.differs))].filter((id) => !own.some((s) => s.id === id));
  return [...own, ...added.sort().map((id) => ({ id, title: titleOf(id) }))];
}

/** Where the Directions screen opens: the first screen any direction changed, else the entry screen. */
export function firstScreen(design: Design, directions: readonly Direction[]): string {
  const differs = screenList(design, directions).find((s) => directions.some((d) => d.differs.includes(s.id)));
  return differs?.id ?? design.file.entry;
}

export const defaultStateOf = (screen: ScreenDef) =>
  screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);

/** The states of a screen across the designs on view, the first design's first. */
export function statesOf(designs: readonly (Design | undefined)[], screen: string): StateDef[] {
  const all = designs.flatMap((d) => d?.screens.find((s) => s.id === screen)?.states ?? []);
  return all.filter((state, i) => all.findIndex((s) => s.id === state.id) === i);
}

/** The markup an opened element has: in the screen, else in a component it places. */
function markupOf(design: Design, screen: string, id: string): string | undefined {
  const parser = new DOMParser();
  const selector = `[data-id="${CSS.escape(id)}"]`;
  for (const html of [design.html[screen] ?? '', ...Object.values(design.components)]) {
    const doc = parser.parseFromString(`<template>${html}</template>`, 'text/html');
    const found = doc.querySelector('template')?.content.querySelector(selector);
    if (found) return found.outerHTML;
  }
  return undefined;
}

/** The states a direction added, or whose opened element it changed, since the version it started from. */
export function changedStates(start: Design, now: Design, screen: string): Set<string> {
  const before = start.screens.find((s) => s.id === screen)?.states ?? [];
  const states = now.screens.find((s) => s.id === screen)?.states ?? [];
  return new Set(
    states
      .filter((state) => {
        const was = before.find((s) => s.id === state.id);
        if (!was || was.open !== state.open) return true;
        return state.open !== null && markupOf(start, screen, state.open) !== markupOf(now, screen, state.open);
      })
      .map((s) => s.id),
  );
}

/** The name the design's next version will have. */
export function nextName(versions: readonly Version[]): string {
  const named = versions.find((v) => v.name !== null)?.name;
  return `v${(named ? Number(named.slice(1)) : 0) + 1}`;
}

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' });

/** When and how a direction stopped being open. */
export function closedWhen(direction: Direction, people: People | undefined): string {
  const { closed, version, state } = direction;
  if (!closed) return '';
  const on = day.format(new Date(closed.at));
  const who = personOf(people, closed.by).name;
  if (state === 'used') return `Used ${on} by ${who}${version?.name ? `, as ${version.name}` : ''}`;
  return closed.for === null ? `Closed ${on} by ${who}` : `Closed ${on}, when “${closed.for}” was used`;
}

/** Comments not yet resolved. */
export const unresolved = ({ comments }: Direction) => comments.open + comments.fixed;

export const countLabel = (n: number) => (n > 99 ? '99+' : String(n));
