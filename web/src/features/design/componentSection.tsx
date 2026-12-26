/* The Components section of a design's Review panel: every component, or the sheet it shares, marked
   as a state is, filtered and sorted by name or by use; and the way through them. The open section (`list`),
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
import { componentPages, type ComponentPage } from './componentSheets.js';
import { useComponentIndex, type ComponentIndex } from './componentUses.js';
import { partsOfPage, standsOf, standTogether } from './partStands.js';
import { useDesignReview } from './reviewData.js';
import { titleOf } from './model.js';
import { lookOf, useQueryChange, type Change } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** What choosing a component changes in the link. */
export const toComponent = (name: string): Change => ({
  component: name,
  list: 'components',
  style: undefined,
  case: undefined,
  comment: undefined,
  finding: undefined,
  break: undefined,
  run: undefined,
  inspect: undefined,
});

const totalOf = ({ names }: ComponentPage, index: ComponentIndex | undefined) =>
  names.reduce((sum, name) => sum + (index?.get(name)?.total ?? 0), 0);

const ordered = (pages: ComponentPage[], index: ComponentIndex | undefined, byUse: boolean) =>
  [...pages].sort((a, b) =>
    byUse ? totalOf(b, index) - totalOf(a, index) || a.title.localeCompare(b.title) : a.title.localeCompare(b.title),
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

export interface ComponentSection {
  /** Undefined for a design without components: the panel then has no sections. */
  sections: Folding | undefined;
  /** The way through the components while their section is open. */
  steps: Steps | undefined;
}

const CHOICES: Reason[] = ['comment', 'fixed', 'changed', 'again', 'undecided'];

/** Every component's or sheet's row, in the order chosen. */
function useRows({ design, project }: ReadyWorkspace) {
  const [params, change] = useQueryChange();
  const look = lookOf(design, params, useTheme());
  const pages = componentPages(design);
  const index = useComponentIndex(design, look.profile.id, pages.length > 0);
  const review = useDesignReview(project).data;
  const waiting = waitingBy(review);
  const { since } = useChangedHere();
  const on = params.get('component') ?? undefined;
  const byUse = params.get('sort') === 'uses';
  const goTo = (name: string) => {
    pressed = on === undefined;
    // A component opens on its uses, whichever tab the screen was left on; a closed panel stays.
    const reset = on === undefined && params.get('panel') !== 'none';
    change({ ...toComponent(name), ...(reset && { panel: undefined }) });
  };
  const rows = ordered(pages, index, byUse).map((page): Listed => ({
    ...componentRow(page, {
      // Said only of a component alone.
      screens: index?.get(page.names[0] ?? '')?.screens.length,
      waiting: page.names.map((name) => waiting.get(name)),
      changed: page.names.some((name) => since?.components?.has(name) === true),
      stand: standTogether(standsOf(review, partsOfPage(page))),
    }),
    names: page.names,
    goTo,
    current: on !== undefined && page.names.includes(on),
    onPick: () => goTo(page.names[0] ?? ''),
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
  const kept = new Set((filtered(screens, choice)[0]?.states ?? []).map((r) => r.key));
  const listed = rows.filter((r) => kept.has(r.key));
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
