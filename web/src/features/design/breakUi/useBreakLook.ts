/* What Break UI puts on Review's screen: the content and condition on the board, the screen's
   findings that are not sorted, the one that is open and the marks over the page. */
import { useMemo, useRef } from 'react';
import { useDesignReview } from '../reviewData.js';
import type { ScreenDef, StateDef } from '../model.js';
import type { Design } from '../model.js';
import type { ReadyWorkspace } from '../workspace.js';
import { useQueryChange } from '../view.js';
import { screenContent } from '../breaking/screen.js';
import { setOf, type SetId } from '../breaking/sets.js';
import { worstWith } from '../breaking/worst.js';
import { worstFirst, type Finding, type FindingPage, type Shown } from '../breaking/findings.js';
import type { Use } from '../breaking/rounds.js';
import { pageOf, useBreakResult } from '../breaking/store.js';
import { CONTENT_SETS, conditionsIn, drawnAt, placeOf, setIn } from './link.js';
import { unsorted, type Sorting } from './sorting.js';
import { marksOf } from './marks.js';
import { useBoardLook } from './useBoardLook.js';

const NONE: never[] = [];

/** A screen's result, with what is left to sort of it, worst first. */
export function useBreakLeft(project: string, workspace: ReadyWorkspace, screen: ScreenDef) {
  const result = useBreakResult(workspace.design, screen);
  const { data } = useDesignReview(project);
  const sorting: Sorting = { entries: data?.sorted ?? NONE, comments: data?.comments ?? NONE };
  const all = worstFirst(result.findings);
  const left = unsorted(all, screen.id, sorting);
  return { result, all, left, sorted: all.length - left.length, sorting };
}

export type BreakLeft = ReturnType<typeof useBreakLeft>;

/** A content set's page. After a run, Worst case has in it what broke at this size. */
function useMade(
  design: Design,
  of: { screen: ScreenDef; state: string; profile: string; set: SetId | undefined; worst: Use[] | undefined },
) {
  const { screen, state, profile, set } = of;
  const broke = set === 'worst' ? of.worst : undefined;
  return useMemo(() => {
    if (!set) return undefined;
    const content = screenContent(design, screen, profile).in(state);
    return broke ? worstWith(content, broke) : setOf(content, set);
  }, [design, screen, state, profile, set, broke]);
}

/** The finding the link names. While a run goes, one may join another or come to be told by another
    of its breaks, which renames it: the one that has its breaks stays open. */
function useOpened(all: readonly Finding[], key: string | null): Finding | undefined {
  const last = useRef<{ key: string; ids: string[] }>(undefined);
  if (key === null) return undefined;
  const before = last.current?.key === key ? last.current.ids : [];
  const found = all.find((f) => f.key === key) ?? all.find((f) => f.ids.some((id) => before.includes(id)));
  if (found) last.current = { key, ids: found.ids };
  return found;
}

/** An opened finding as it is at the size on the board: its page there, and what that has on it. */
function useHere(
  design: Design,
  { screen, state }: { screen: ScreenDef; state: string },
  opened: Finding | undefined,
  place: string,
) {
  // A run tells its findings anew each time: the page is made again only when its values change.
  const uses = opened && JSON.stringify(opened.at[place]?.uses ?? opened.uses);
  const page = useMemo(
    () => opened && pageOf(design, screen, opened, place, state),
    [design, screen, state, opened?.key, uses, place],
  );
  const shown = opened?.at[place];
  return { page, shown, openedHere: opened && { ...opened, ...shown } };
}

/** The content drawn instead of the profile's: a finding's own, else the chosen set's. One that
    Worst case shows too is left on it when it is on the board, with the others' marks. */
function useContent(workspace: ReadyWorkspace, screen: ScreenDef, board: Board, on: On) {
  const [params] = useQueryChange();
  const { design } = workspace;
  const { opened, page, place, worst } = on;
  const chosen = setIn(params);
  const kept = chosen === 'worst' && opened?.worst.includes(place) === true && opened.places.includes(place);
  const set = page && 'set' in page ? page.set : chosen;
  const own = page && 'fixture' in page && !kept ? page.fixture : undefined;
  const made = useMade(design, { screen, state: board.state.id, profile: board.profile.id, set, worst });
  return { set, own, fixture: own ?? made };
}

/** The finding that is open, what its page shows, and the size or condition looked at. */
interface On {
  opened: Finding | undefined;
  page: FindingPage | undefined;
  place: string;
  worst: Use[] | undefined;
}

/** What the caption says of the content; undefined for the design's own. */
function saidOf({ set, own }: ReturnType<typeof useContent>, shown: Shown | Finding | undefined): string | undefined {
  if (!own) return CONTENT_SETS.find((s) => s.id === set)?.label;
  const size = shown?.from && `${shown.from.size} ${shown.from.unit}${shown.from.size === 1 ? '' : 's'}`;
  return [shown?.name, size].filter(Boolean).join(', ');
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
  const opened = useOpened(breaks.all, key);
  const under = conditionsIn(design, params);
  const place = placeOf(under, board.viewport.id);
  const { page, shown, openedHere } = useHere(design, { screen, state: board.state.id }, opened, place);
  const worst = breaks.result.worst[place];
  const content = useContent(workspace, screen, board, { opened, page, place, worst });
  const drawn = drawnAt(design, board.viewport, under);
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
    openedHere,
    under,
    place,
    /** The page is asked what to mark. */
    asks,
    fixture: content.fixture,
    viewport: drawn.viewport,
    conditions: drawn.conditions,
    said: saidOf(content, shown ?? opened),
    marks: seen ? marksOf(breaks, { opened, seen, place }) : [],
    /** The board is still being looked at. */
    looking: asks && !seen,
  };
}

export type BreakLook = ReturnType<typeof useBreakLook>;
