/* The Components section of a design's Review panel: every component with the screens that use it
   and its open comments, by name or by use; and the way through them. The open section (`list`),
   the component on the stage (`component`) and the order (`sort`) are in the link. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../components/Theme.js';
import { Icon } from '../../components/Icon.js';
import { MenuButton } from '../../components/Menu.js';
import { Message } from '../../components/Message.js';
import type { RailSection } from '../../components/RailSections.js';
import { Search, StateRow, type Folding } from '../../components/ScreenTree.js';
import type { TreeState } from '../../components/screenRows.js';
import type { Steps } from '../../components/StateSteps.js';
import { useComponentIndex, type ComponentIndex } from './componentUses.js';
import { titleOf } from './model.js';
import { isUnfixed } from './places.js';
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

export const usedSaid = (screens: number | undefined): string | undefined => {
  if (screens === undefined) return undefined;
  if (screens === 0) return 'unused';
  return screens === 1 ? '1 screen' : `${screens} screens`;
};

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
let pressed = false;

function useKept(project: string) {
  const [query, setQuery] = useState(() => searches.get(project) ?? '');
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-current="true"]');
    row?.scrollIntoView?.({ block: 'nearest' });
    if (pressed) row?.focus({ preventScroll: true });
    pressed = false;
  }, []);
  const onQuery = (next: string) => {
    searches.set(project, next);
    setQuery(next);
  };
  return { query, onQuery, list };
}

function ComponentList({ rows, project }: { rows: TreeState[]; project: string }) {
  const { query, onQuery, list } = useKept(project);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = rows.filter((r) => words.every((w) => r.title.toLowerCase().includes(w)));
  return (
    <>
      <Search
        query={query}
        onQuery={onQuery}
        first={found[0]?.onPick}
        label="Search components"
        placeholder="Component"
      />
      <ul className="st-list" ref={list}>
        {found.map((row) => (
          <StateRow key={row.key} state={row} />
        ))}
      </ul>
      {found.length === 0 && (
        <Message small>
          <p>{`No component is named “${query.trim()}”.`}</p>
        </Message>
      )}
    </>
  );
}

function stepsOf(names: string[], on: string | undefined, pick: (name: string) => void): Steps {
  const at = on === undefined ? -1 : names.indexOf(on);
  const to = (by: 1 | -1) => {
    const from = at < 0 && by < 0 ? 0 : at;
    return names[(from + by + names.length) % names.length] as string;
  };
  return {
    noun: 'component',
    at,
    total: names.length,
    previous: titleOf(to(-1)),
    next: titleOf(to(1)),
    onStep: (by) => pick(to(by)),
  };
}

/** How many comments are open on each component. */
function openBy(review: DesignReviewResponse | undefined): Map<string, number> {
  const open = new Map<string, number>();
  for (const c of review?.comments ?? [])
    if (c.component !== undefined && isUnfixed(c)) open.set(c.component, (open.get(c.component) ?? 0) + 1);
  return open;
}

export interface ComponentSection {
  /** Undefined for a design without components: the panel then has no sections. */
  sections: Folding | undefined;
  /** The way through the components while their section is open. */
  steps: Steps | undefined;
}

export function useComponentSection({ design, project }: ReadyWorkspace): ComponentSection {
  const [params, change] = useQueryChange();
  const look = lookOf(design, params, useTheme());
  const names = Object.keys(design.components);
  const index = useComponentIndex(design, look.profile.id, names.length > 0);
  const review = useDesignReview(project).data;
  if (names.length === 0) return { sections: undefined, steps: undefined };
  const on = params.get('component') ?? undefined;
  const open = params.get('list') ?? (on === undefined ? 'screens' : 'components');
  const byUse = params.get('sort') === 'uses';
  const waiting = openBy(review);
  const list = ordered(names, index, byUse);
  const pick = (name: string) => change(toComponent(name));
  const rows = list.map((name): TreeState => ({
    key: name,
    title: titleOf(name),
    current: name === on,
    note: usedSaid(index?.get(name)?.screens.length),
    count: waiting.get(name),
    onPick: () => {
      pressed = on === undefined;
      pick(name);
    },
  }));
  const section: RailSection = {
    id: 'components',
    name: 'Components',
    count: names.length,
    action: <SortButton byUse={byUse} onSort={(sort) => change({ sort })} />,
    children: <ComponentList rows={rows} project={project} />,
  };
  return {
    sections: { open, onOpen: (id) => change({ list: id }), others: [section] },
    steps: open === 'components' ? stepsOf(list, on, pick) : undefined,
  };
}
