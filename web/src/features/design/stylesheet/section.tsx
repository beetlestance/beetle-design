/* The Stylesheet section of a design's Review panel: its pages, marked and filtered as the other
   sections' rows are, and the way through them. The page on the stage (`style`) is in the link. */
import type { DesignPartStand } from '@beetle-design/contracts';
import { useTheme } from '../../../components/Theme.js';
import type { RailSection } from '../../../components/RailSections.js';
import { emptySaid, StateRow } from '../../../components/ScreenTree.js';
import { filtered, nextWaiting, statesSaid, type TreeState } from '../../../components/screenRows.js';
import type { Steps } from '../../../components/StateSteps.js';
import { Message } from '../../../components/Message.js';
import { rowSaid, waitingBy, type Waiting } from '../componentRows.js';
import { asGroup, type Found } from '../railRows.js';
import { standsOf, statesUnder } from '../partStands.js';
import { useDesignReview } from '../reviewData.js';
import { pageOfComment } from './comments.js';
import { lookOf, NO_COMPARE, useQueryChange, type Change } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { pageChanged, type Page, type PageId } from './pages.js';
import { usePages } from './usePages.js';

const LEFT = Object.fromEntries(Object.entries(NO_COMPARE).filter(([key]) => key !== 'inspect'));

/** What choosing a page changes in the link; Inspect goes along. */
export const toPage = (page: PageId): Change => ({
  ...LEFT,
  style: page,
  list: 'stylesheet',
  comment: undefined,
  finding: undefined,
  component: undefined,
  case: undefined,
  break: undefined,
});

/** As `toPage`, and a comparison goes on, on the page. */
export const openPage = (params: URLSearchParams, page: PageId): Change => ({
  ...toPage(page),
  against: params.get('against') ?? undefined,
  way: params.get('way') ?? undefined,
});

function rowOf(page: Page, said: RowSaid, current: boolean, onPick: () => void): TreeState {
  // As its hint counts: the Brand page's colours are not drawings of it.
  const size = String(Number.parseInt(page.holds, 10));
  const row = rowSaid(said.waiting, { changed: said.changed, size, stand: said.stand });
  return { key: page.id, title: page.title, current, onPick, ...row, hint: page.holds };
}

interface RowSaid {
  waiting: Waiting;
  changed: boolean;
  stand: DesignPartStand | undefined;
}

/** Each page's row, with what waits on its comments and its approval. */
export function useStyleRows(workspace: ReadyWorkspace) {
  const [params, change] = useQueryChange();
  const look = lookOf(workspace.design, params, useTheme());
  const { pages, before, since } = usePages(workspace, look.skin.id);
  const review = useDesignReview(workspace.project).data;
  const waiting = waitingBy(review, (c) => pageOfComment(workspace.design, c));
  const on = params.get('style');
  const rows = pages.map((page) => {
    const was = before?.find((p) => p.id === page.id);
    const states = statesUnder(review, [{ kind: 'page', name: page.id }]);
    const said = {
      waiting: waiting.get(page.id) ?? { open: 0, fixed: false },
      changed: states > 0 || (before !== undefined && pageChanged(page, was)),
      stand: standsOf(review, [{ kind: 'page', name: page.id }])[0],
    };
    const row = rowOf(page, said, page.id === on, () => change(openPage(params, page.id)));
    return { ...row, states };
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

/** The section of the pages that the filter and the search leave, and the way through them; none
    where the design has no page. */
export function styleSection(rows: TreeState[], { choice, query, since }: Found) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const listed = filtered(asGroup('stylesheet', rows), choice)[0]?.states ?? [];
  const found = statesSaid(
    listed.filter((row) => words.every((w) => row.title.toLowerCase().includes(w))),
    choice,
  );
  const section: RailSection | undefined =
    rows.length === 0
      ? undefined
      : {
          id: 'stylesheet',
          name: 'Stylesheet',
          count: found.length,
          children: <PageList rows={found} empty={emptySaid(query, choice, since, 'page')} />,
        };
  return { section, found, steps: stepsOf(found.length > 0 ? found : rows), next: nextWaiting(rows, found) };
}
