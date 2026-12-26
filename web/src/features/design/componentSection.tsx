/* The Components section of a design's Review panel: every component, marked as a state is, filtered
   and sorted by name or by use; and the way through them. The open section (`list`),
   the component on the stage (`component`) and the order (`sort`) are in the link. */
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../components/Theme.js';
import { Icon } from '../../components/Icon.js';
import { MenuButton } from '../../components/Menu.js';
import { Message } from '../../components/Message.js';
import type { RailSection } from '../../components/RailSections.js';
import { emptySaid, Search, StateRow, type Folding } from '../../components/ScreenTree.js';
import {
  choiceIn,
  filtered,
  pickChoice,
  type Choice,
  type Reason,
  type TreeScreen,
  type TreeState,
} from '../../components/screenRows.js';
import { FilterButton, SectionName } from '../../components/ScreensLine.js';
import type { Steps } from '../../components/StateSteps.js';
import { useChangedHere } from './changed/context.js';
import { componentRow, waitingBy } from './componentRows.js';
import { listedComponents, useComponentIndex, type ComponentIndex } from './componentUses.js';
import { useDesignReview } from './reviewData.js';
import { lookOf, useQueryChange, type Change } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** What choosing a component changes in the link. */
export const toComponent = (name: string): Change => ({
  component: name,
  list: 'components',
  case: undefined,
  comment: undefined,
  finding: undefined,
  break: undefined,
  run: undefined,
  inspect: undefined,
});

const ordered = (names: string[], index: ComponentIndex | undefined, byUse: boolean) =>
  [...names].sort((a, b) =>
    byUse ? (index?.get(b)?.total ?? 0) - (index?.get(a)?.total ?? 0) || a.localeCompare(b) : a.localeCompare(b),
  );

function SortButton({ byUse, onSort }: { byUse: boolean; onSort: (sort: string | undefined) => void }) {
  const row = (id: string, name: string, on: boolean, sort: string | undefined) => ({
    id,
    name,
    checked: on,
    onPick: () => onSort(sort),
  });
  const entries = [row('name', 'Name', !byUse, undefined), row('uses', 'Most used', byUse, 'uses')];
  return (
    <MenuButton
      className="st-filter"
      aria-label={`Sort components: ${byUse ? 'most used' : 'name'}`}
      menu={{ heading: 'Sort', entries, place: 'side' }}
    >
      <Icon name="sort" />
    </MenuButton>
  );
}

/* A screen and a component are different pages, so the panel is made anew between them: what was
   searched for is kept, and the chosen row is shown again, with the focus if a press there chose
   it. */
const searches = new Map<string, string>();
const choices = new Map<string, Choice>();
let pressed = false;

export function useHeld<T>(held: Map<string, T>, project: string, none: T) {
  const [value, setValue] = useState(() => held.get(project) ?? none);
  const set = (next: T) => {
    held.set(project, next);
    setValue(next);
  };
  return [value, set] as const;
}

const matching = (rows: TreeState[], query: string) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => words.every((w) => r.title.toLowerCase().includes(w)));
};

function useKept() {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-current="true"]');
    row?.scrollIntoView?.({ block: 'nearest' });
    if (pressed) row?.focus({ preventScroll: true });
    pressed = false;
  }, []);
  return list;
}

function ComponentList(props: {
  found: TreeState[];
  query: string;
  onQuery: (query: string) => void;
  empty: string | undefined;
}) {
  const { found, query, onQuery, empty } = props;
  const list = useKept();
  return (
    <>
      <Search
        query={query}
        onQuery={onQuery}
        first={found[0]?.onPick}
        label="Search components"
        placeholder="Component"
      />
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
function stepsOf(rows: TreeState[], found: TreeState[]): Steps {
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

export interface ComponentSection {
  /** Undefined for a design without components: the panel then has no sections. */
  sections: Folding | undefined;
  /** The way through the components while their section is open. */
  steps: Steps | undefined;
}

const CHOICES: Reason[] = ['comment', 'fixed', 'changed'];

/** Every component's row, in the order chosen. */
function useRows({ design, project }: ReadyWorkspace) {
  const [params, change] = useQueryChange();
  const look = lookOf(design, params, useTheme());
  const names = listedComponents(design);
  const index = useComponentIndex(design, look.profile.id, names.length > 0);
  const waiting = waitingBy(useDesignReview(project).data);
  const { since } = useChangedHere();
  const on = params.get('component') ?? undefined;
  const byUse = params.get('sort') === 'uses';
  const rows = ordered(names, index, byUse).map((name): TreeState => ({
    ...componentRow(name, {
      screens: index?.get(name)?.screens.length,
      waiting: waiting.get(name),
      changed: since?.components?.has(name) === true,
    }),
    current: name === on,
    onPick: () => {
      pressed = on === undefined;
      // A component opens on its uses, whichever tab the screen was left on; a closed panel stays.
      const reset = on === undefined && params.get('panel') !== 'none';
      change({ ...toComponent(name), ...(reset && { panel: undefined }) });
    },
  }));
  const held = since && { label: since.label, settling: since.components === undefined };
  return { rows, since: held, on, byUse };
}

/** The rows as the filter reads them: one group of states. */
const grouped = (rows: TreeState[]): TreeScreen[] => [
  { id: 'components', title: 'Components', open: true, states: rows, onPick: () => undefined },
];

export function useComponentSection(workspace: ReadyWorkspace): ComponentSection {
  const { project } = workspace;
  const [params, change] = useQueryChange();
  const [query, onQuery] = useHeld(searches, project, '');
  const [chosen, onChoice] = useHeld<Choice>(choices, project, 'all');
  const { rows, since, on, byUse } = useRows(workspace);
  if (rows.length === 0) return { sections: undefined, steps: undefined };
  const open = params.get('list') ?? (on === undefined ? 'screens' : 'components');
  const screens = grouped(rows);
  const choice = choiceIn(screens, chosen, since);
  const listed = filtered(screens, choice)[0]?.states ?? [];
  const found = matching(listed, query);
  const filter = {
    screens,
    choice,
    since,
    choices: CHOICES,
    of: 'components',
    onChoice: (to: Choice) => {
      if (open !== 'components') change({ list: 'components' });
      pickChoice(screens, to, onChoice);
    },
  };
  const section: RailSection = {
    id: 'components',
    name: <SectionName name="Components" choice={choice} />,
    count: listed.length,
    action: (
      <span className="st-acts">
        <FilterButton {...filter} />
        <SortButton byUse={byUse} onSort={(sort) => change({ sort, list: 'components' })} />
      </span>
    ),
    children: <ComponentList {...{ found, query, onQuery }} empty={emptySaid(query, choice, since, 'component')} />,
  };
  return {
    sections: { open, onOpen: (id) => change({ list: id }), others: [section] },
    steps: open === 'components' ? stepsOf(rows, found) : undefined,
  };
}
