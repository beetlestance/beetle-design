/* The Components section of a design's Review panel: every component, or the sheet it shares, by
   name, marked as a state is; and the way through them. The panel's one search and filter leave what
   it lists (useRail.ts). The component on the stage (`component`) is in the link. */
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../components/Theme.js';
import { Message } from '../../components/Message.js';
import type { RailSection } from '../../components/RailSections.js';
import { emptySaid, StateRow } from '../../components/ScreenTree.js';
import { filtered, nextWaiting, statesSaid, type TreeState } from '../../components/screenRows.js';
import type { Steps } from '../../components/StateSteps.js';
import { useComponentChanges } from './changed/context.js';
import { componentRow, waitingBy } from './componentRows.js';
import { componentPages } from './componentSheets.js';
import { useComponentIndex } from './useComponentIndex.js';
import { partsOfPage, standsOf, standTogether, statesUnder } from './partStands.js';
import { asGroup, type Found } from './railRows.js';
import { useDesignReview } from './reviewData.js';
import { titleOf } from './model.js';
import { lookOf, useQueryChange, type Change } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** What choosing a component changes in the link; Inspect goes along. */
export const toComponent = (name: string): Change => ({
  component: name,
  list: 'components',
  style: undefined,
  case: undefined,
  // A change chosen while comparing is the component's that is left.
  sel: undefined,
  comment: undefined,
  finding: undefined,
  break: undefined,
  run: undefined,
  as: undefined,
});

/* A screen and a component are different pages, so the panel is made anew between them: the chosen
   row takes the focus again if a press there chose it. The panel brings it into view itself. */
let pressed = false;

export function useHeld<T>(held: Map<string, T>, project: string, none: T) {
  const [value, setValue] = useState(() => held.get(project) ?? none);
  const set = (next: T) => {
    held.set(project, next);
    setValue(next);
  };
  return [value, set] as const;
}

/** A row and the way to one of the components it stands for. */
type Listed = TreeState & { names: string[]; goTo: (name: string) => void };

const holds = (words: string[], text: string) => words.every((w) => text.toLowerCase().includes(w));

/** What the search finds: a row by its title, and a sheet also by a component's name, which the row
    then goes to. */
function matching(rows: Listed[], query: string): Listed[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.flatMap((row) => {
    if (holds(words, row.title)) return [row];
    const name = row.names.find((n) => holds(words, `${row.title} ${titleOf(n)}`));
    return name === undefined ? [] : [{ ...row, onPick: () => row.goTo(name) }];
  });
}

function useKept() {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-current="true"]');
    if (pressed) row?.focus({ preventScroll: true });
    pressed = false;
  }, []);
  return list;
}

function ComponentList({ found, empty }: { found: TreeState[]; empty: string | undefined }) {
  const list = useKept();
  return (
    <>
      <ul className="st-list st-states" ref={list}>
        {found.map((row) => (
          <StateRow key={row.key} state={row} />
        ))}
      </ul>
      {found.length === 0 && empty && (
        <Message small>
          <p>{empty}</p>
        </Message>
      )}
    </>
  );
}

/** Previous and next through what is listed, as Screens goes through what its filter lists: from
    one that is not listed they go to the nearest, and only how many there are is said. */
function stepsOf(rows: Listed[], found: Listed[]): Steps {
  const here = rows.findIndex((r) => r.current);
  const listed = new Set(found.map((r) => r.key));
  const after = rows.slice(here + 1).filter((r) => listed.has(r.key));
  const before = rows.slice(0, Math.max(0, here)).filter((r) => listed.has(r.key));
  const next = after[0] ?? before[0];
  const previous = before.at(-1) ?? after.at(-1);
  return {
    noun: 'component',
    at: found.findIndex((r) => r.current),
    total: found.length,
    previous: previous?.title,
    next: next?.title,
    onStep: (by) => (by > 0 ? next : previous)?.onPick(),
  };
}

/** Every component's or sheet's row, by name. */
export function useComponentRows({ design, project }: ReadyWorkspace) {
  const [params, change] = useQueryChange();
  const look = lookOf(design, params, useTheme());
  const pages = componentPages(design);
  const index = useComponentIndex(design, look.profile.id, pages.length > 0);
  const review = useDesignReview(project).data;
  const waiting = waitingBy(review);
  const since = useComponentChanges();
  const on = params.get('component') ?? undefined;
  const goTo = (name: string) => {
    pressed = on === undefined;
    // A component opens on its uses, or its changes while comparing, whichever tab the screen was
    // left on; a closed panel stays.
    const reset = on === undefined && params.get('panel') !== 'none';
    change({ ...toComponent(name), ...(reset && { panel: undefined }) });
  };
  const byName = [...pages].sort((a, b) => a.title.localeCompare(b.title));
  const rows = byName.map((page): Listed => {
    const states = statesUnder(review, partsOfPage(page));
    const row = componentRow(page, {
      // Said only of a component alone.
      screens: design.screens.length > 0 ? index?.get(page.names[0] ?? '')?.screens.length : undefined,
      waiting: page.names.map((name) => waiting.get(name)),
      changed: states > 0 || page.names.some((name) => since?.components?.has(name) === true),
      stand: standTogether(standsOf(review, partsOfPage(page))),
    });
    const current = on !== undefined && page.names.includes(on);
    return { ...row, states, names: page.names, goTo, current, onPick: () => goTo(page.names[0] ?? '') };
  });
  return { rows, settling: since !== undefined && since.components === undefined };
}

/** The section of the rows that the filter and the search leave, and the way through them; none for
    a design without components. */
export function componentSection(rows: Listed[], { choice, query, since }: Found) {
  const kept = new Set((filtered(asGroup('components', rows), choice)[0]?.states ?? []).map((r) => r.key));
  const listed = rows.filter((r) => kept.has(r.key));
  const found = statesSaid(matching(listed, query), choice);
  const section: RailSection | undefined =
    rows.length === 0
      ? undefined
      : {
          id: 'components',
          name: 'Components',
          count: found.length,
          children: <ComponentList found={found} empty={emptySaid(query, choice, since, 'component')} />,
        };
  return { section, found, steps: stepsOf(rows, found), next: nextWaiting(rows, found) };
}
