/* What Break UI puts on Review's screen: the content and condition on the board, the screen's
   findings that are not sorted, the one that is open and the marks over the page. */
import { useMemo } from 'react';
import { useDesignReview } from '../reviewData.js';
import type { ScreenDef, StateDef } from '../model.js';
import type { ReadyWorkspace } from '../workspace.js';
import { useQueryChange } from '../view.js';
import { screenContent } from '../breaking/screen.js';
import { setOf } from '../breaking/sets.js';
import { worstFirst, type Finding, type FindingPage, type ScreenResult } from '../breaking/findings.js';
import { pageOf, useBreakResults } from '../breaking/store.js';
import { CONTENT_SETS, conditionIn, drawnAt, setIn } from './link.js';
import { unsorted, type Sorting } from './sorting.js';
import { marksOf } from './marks.js';
import { useBoardLook } from './useBoardLook.js';

const NONE: never[] = [];

/** A screen's result, with what is left to sort of it, worst first. */
export function useBreakLeft(project: string, workspace: ReadyWorkspace, screen: ScreenDef) {
  const result = useBreakResults(workspace.design).get(screen.id) as ScreenResult;
  const { data } = useDesignReview(project);
  const sorting: Sorting = { entries: data?.sorted ?? NONE, comments: data?.comments ?? NONE };
  const all = worstFirst(result.findings);
  const left = unsorted(all, screen.id, sorting);
  return { result, all, left, sorted: all.length - left.length, sorting };
}

export type BreakLeft = ReturnType<typeof useBreakLeft>;

/** The content drawn instead of the profile's: a finding's own, else the chosen set's. One that
    Worst case shows too is left on it when it is on the board, with the others' marks. */
function useContent(workspace: ReadyWorkspace, screen: ScreenDef, profile: string, on: On) {
  const [params] = useQueryChange();
  const { design } = workspace;
  const { opened, page, place } = on;
  const chosen = setIn(params);
  const kept = chosen === 'worst' && opened?.worst.includes(place) === true;
  const set = page && 'set' in page ? page.set : chosen;
  const own = page && 'fixture' in page && !kept ? page.fixture : undefined;
  const made = useMemo(
    () => (set ? setOf(screenContent(design, screen, profile), set) : undefined),
    [design, screen, profile, set],
  );
  return { set, own, fixture: own ?? made };
}

/** The finding that is open, what its page shows, and the size or condition looked at. */
interface On {
  opened: Finding | undefined;
  page: FindingPage | undefined;
  place: string;
}

/** What the caption says of the content; undefined for the design's own. */
function saidOf({ set, own }: ReturnType<typeof useContent>, opened: Finding | undefined): string | undefined {
  if (!own) return CONTENT_SETS.find((s) => s.id === set)?.label;
  const size = opened?.from && `${opened.from.size} ${opened.from.unit}${opened.from.size === 1 ? '' : 's'}`;
  return [opened?.name, size].filter(Boolean).join(', ');
}

export interface Board {
  state: StateDef;
  profile: { id: string };
  skin: { id: string };
  viewport: ReadyWorkspace['design']['file']['viewports'][number];
  /** The Findings panel is open, or no panel is, over a page that does not run: marks are drawn. */
  marked: boolean;
}

export function useBreakLook(workspace: ReadyWorkspace, screen: ScreenDef, board: Board) {
  const [params] = useQueryChange();
  const { design, project, direction } = workspace;
  const breaks = useBreakLeft(project, workspace, screen);
  // Findings are the design's own: a direction has none.
  const key = direction ? null : params.get('break');
  const opened = breaks.all.find((f) => f.key === key);
  const page = useMemo(() => opened && pageOf(design, screen, opened), [design, screen, opened?.key]);
  const condition = conditionIn(design, params);
  const place = condition ?? board.viewport.id;
  const content = useContent(workspace, screen, board.profile.id, { opened, page, place });
  const drawn = drawnAt(design, board.viewport, condition);
  const asks = !direction && board.marked && (opened !== undefined || content.set === 'worst');
  const view = asks
    ? {
        ...{ screen, state: board.state, profile: board.profile.id, skin: board.skin.id },
        ...{ fixture: content.fixture, conditions: drawn.conditions },
      }
    : undefined;
  const seen = useBoardLook(design, view, drawn.viewport);
  return {
    ...breaks,
    opened,
    condition,
    fixture: content.fixture,
    viewport: drawn.viewport,
    conditions: drawn.conditions,
    said: saidOf(content, opened),
    marks: seen ? marksOf(breaks, { opened, seen, place }) : [],
    /** The board is still being looked at. */
    looking: asks && !seen,
  };
}

export type BreakLook = ReturnType<typeof useBreakLook>;
