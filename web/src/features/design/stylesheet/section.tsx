/* The Stylesheet section of a design's Review panel: its pages, marked and filtered as the other
   sections' rows are, and the way through them. The page on the stage (`style`) is in the link. */
import type { DesignPartStand } from '@beetle-design/contracts';
import { useTheme } from '../../../components/Theme.js';
import type { RailSection } from '../../../components/RailSections.js';
import { StateRow, type Folding } from '../../../components/ScreenTree.js';
import {
  choiceIn,
  filtered,
  NOTHING_SAID,
  pickChoice,
  type Choice,
  type Reason,
  type TreeScreen,
  type TreeState,
} from '../../../components/screenRows.js';
import { FilterButton, SectionName } from '../../../components/ScreensLine.js';
import type { Steps } from '../../../components/StateSteps.js';
import { Message } from '../../../components/Message.js';
import { rowSaid, waitingBy, type Waiting } from '../componentRows.js';
import { useComponentSection, useHeld } from '../componentSection.js';
import { standsOf } from '../partStands.js';
import { useDesignReview } from '../reviewData.js';
import { pageOfComment } from './comments.js';
import { lookOf, NO_COMPARE, useQueryChange, type Change } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { pageChanged, type Page, type PageId } from './pages.js';
import { usePages } from './usePages.js';

/** What choosing a page changes in the link. */
export const toPage = (page: PageId): Change => ({
  ...NO_COMPARE,
  style: page,
  list: 'stylesheet',
  comment: undefined,
  finding: undefined,
  component: undefined,
  case: undefined,
  break: undefined,
});

const choices = new Map<string, Choice>();
const CHOICES: Reason[] = ['comment', 'fixed', 'changed', 'again', 'undecided'];

function rowOf(page: Page, said: RowSaid, current: boolean, onPick: () => void): TreeState {
  const size = String(page.items.length);
  const row = rowSaid(said.waiting, { changed: said.changed, size, stand: said.stand });
  return { key: page.id, title: page.title, current, onPick, ...row, hint: page.holds };
}

interface RowSaid {
  waiting: Waiting;
  changed: boolean;
  stand: DesignPartStand | undefined;
}

/** Each page's row, with what waits on its comments and its approval. */
function useRows(workspace: ReadyWorkspace) {
  const [params, change] = useQueryChange();
  const look = lookOf(workspace.design, params, useTheme());
  const { pages, before, since } = usePages(workspace, look.skin.id);
  const review = useDesignReview(workspace.project).data;
  const waiting = waitingBy(review, (c) => pageOfComment(workspace.design, c));
  const on = params.get('style');
  const rows = pages.map((page) => {
    const was = before?.find((p) => p.id === page.id);
    const said = {
      waiting: waiting.get(page.id) ?? { open: 0, fixed: false },
      changed: before !== undefined && pageChanged(page, was),
      stand: standsOf(review, [{ kind: 'page', name: page.id }])[0],
    };
    return rowOf(page, said, page.id === on, () => change(toPage(page.id)));
  });
  return { pages, rows, since };
}

/** Previous and next through the pages listed; from none of them they go to the first. */
function stepsOf(rows: TreeState[]): Steps {
  const at = rows.findIndex((r) => r.current);
  const next = rows[(at + 1) % rows.length];
  const previous = rows[at < 0 ? rows.length - 1 : (at + rows.length - 1) % rows.length];
  return {
    noun: 'page',
    at,
    total: rows.length,
    previous: previous?.title,
    next: next?.title,
    onStep: (by) => (by > 0 ? next : previous)?.onPick(),
  };
}

function PageList({ rows, empty }: { rows: TreeState[]; empty: string | undefined }) {
  return (
    <>
      <ul className="st-list st-states">
        {rows.map((row) => (
          <StateRow key={row.key} state={row} />
        ))}
      </ul>
      {rows.length === 0 && empty && (
        <Message small>
          <p>{empty}</p>
        </Message>
      )}
    </>
  );
}

export interface StyleSection {
  /** Undefined where the design has no page to show: the panel then has no such section. */
  section: RailSection | undefined;
  steps: Steps | undefined;
}

export function useStyleSection(workspace: ReadyWorkspace): StyleSection {
  const [params, change] = useQueryChange();
  const { pages, rows, since } = useRows(workspace);
  const [chosen, onChoice] = useHeld<Choice>(choices, workspace.project, 'all');
  if (pages.length === 0) return { section: undefined, steps: undefined };
  const screens: TreeScreen[] = [
    { id: 'stylesheet', title: 'Stylesheet', open: true, states: rows, onPick: () => undefined },
  ];
  const choice = choiceIn(screens, chosen, since);
  const listed = filtered(screens, choice)[0]?.states ?? [];
  const holds = new Map(pages.map((p) => [p.id as string, p.items.length]));
  const filter = {
    screens,
    choice,
    since,
    choices: CHOICES,
    of: 'stylesheet',
    onChoice: (to: Choice) => {
      if (params.get('list') !== 'stylesheet') change({ list: 'stylesheet' });
      pickChoice(screens, to, onChoice);
    },
  };
  const section: RailSection = {
    id: 'stylesheet',
    name: <SectionName name="Stylesheet" choice={choice} />,
    count: listed.reduce((n, row) => n + (holds.get(row.key) ?? 0), 0),
    action: (
      <span className="st-acts">
        <FilterButton {...filter} />
      </span>
    ),
    children: <PageList rows={listed} empty={choice === 'all' ? undefined : NOTHING_SAID[choice]} />,
  };
  return { section, steps: stepsOf(listed.length > 0 ? listed : rows) };
}

/** The sections under Screens and the way through the open one's list; neither where the design has
    only screens. */
export function useSections(workspace: ReadyWorkspace): { sections: Folding | undefined; steps: Steps | undefined } {
  const [params, change] = useQueryChange();
  const components = useComponentSection(workspace);
  const style = useStyleSection(workspace);
  const others = [...(components.sections?.others ?? []), ...(style.section ? [style.section] : [])];
  const onStage = params.has('style') ? 'stylesheet' : params.has('component') ? 'components' : 'screens';
  const asked = params.get('list') ?? onStage;
  const open = others.some((s) => s.id === asked) ? asked : 'screens';
  const sections = others.length > 0 ? { open, others, onOpen: (id: string) => change({ list: id }) } : undefined;
  return { sections, steps: open === 'stylesheet' ? style.steps : components.steps };
}
