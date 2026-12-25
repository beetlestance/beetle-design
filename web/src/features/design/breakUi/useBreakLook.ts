/* What Break UI puts on Review's screen: the content and condition on the board, the screen's
   findings that are not sorted, the one that is open and the marks over the page. */
import { useMemo } from 'react';
import { useDesignReview } from '../reviewData.js';
import type { ScreenDef } from '../model.js';
import type { ReadyWorkspace } from '../workspace.js';
import { useQueryChange } from '../view.js';
import { screenContent } from '../breaking/screen.js';
import { setOf } from '../breaking/sets.js';
import { worstFirst, type Finding, type FindingPage, type ScreenResult } from '../breaking/findings.js';
import { pageOf, useBreakResults } from '../breaking/store.js';
import { CONTENT_SETS, conditionIn, drawnAt, setIn } from './link.js';
import { unsorted, type Sorting } from './sorting.js';
import type { NumberedMark } from './BreakMarks.js';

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

/** The content drawn instead of the profile's: a finding's own, else the chosen set's. */
function useContent(workspace: ReadyWorkspace, screen: ScreenDef, profile: string, page: FindingPage | undefined) {
  const [params] = useQueryChange();
  const { design } = workspace;
  const set = page && 'set' in page ? page.set : setIn(params);
  const own = page && 'fixture' in page ? page.fixture : undefined;
  const made = useMemo(
    () => (set ? setOf(screenContent(design, screen, profile), set) : undefined),
    [design, screen, profile, set],
  );
  return { set, own, fixture: own ?? made };
}

/** Worst first, the open one before the others: the first on an element is its mark. */
function onBoard(breaks: BreakLeft, opened: Finding | undefined, set: string | undefined, place: string) {
  const { left, result } = breaks;
  const looked = result.looked.includes(place);
  // A finding's page shows its own mark, and those whose values are on that page too.
  if (opened) {
    const values = JSON.stringify(opened.uses);
    const also = left.filter((f) => f !== opened && JSON.stringify(f.uses) === values && f.places.includes(place));
    return [opened, ...also];
  }
  if (set !== 'worst') return [];
  return left.filter((f) => (looked ? f.worst.includes(place) : f.worst.length > 0));
}

/** One mark for an element, numbered as the finding is in the list. */
function marksOf(breaks: BreakLeft, opened: Finding | undefined, set: string | undefined, place: string) {
  const { left } = breaks;
  const shown = opened && !left.includes(opened) ? [opened] : left;
  const marks = new Map<string, NumberedMark>();
  for (const finding of onBoard(breaks, opened, set, place)) {
    const [anchor] = finding.anchors;
    // Worst case shows every row, so a mark there is not on one of them.
    const at = opened ? finding : { ...finding, row: undefined };
    const key = `${anchor?.file}|${anchor?.id}|${at.row}`;
    if (!marks.has(key)) marks.set(key, { finding: at, n: shown.indexOf(finding) + 1, selected: finding === opened });
  }
  return [...marks.values()].sort((a, b) => a.n - b.n);
}

/** What the caption says of the content; undefined for the design's own. */
function saidOf({ set, own }: ReturnType<typeof useContent>, opened: Finding | undefined): string | undefined {
  if (!own) return CONTENT_SETS.find((s) => s.id === set)?.label;
  const size = opened?.from && `${opened.from.size} ${opened.from.unit}${opened.from.size === 1 ? '' : 's'}`;
  return [opened?.name, size].filter(Boolean).join(', ');
}

export function useBreakLook(
  workspace: ReadyWorkspace,
  screen: ScreenDef,
  look: { profile: { id: string }; viewport: ReadyWorkspace['design']['file']['viewports'][number] },
) {
  const [params] = useQueryChange();
  const { design, project, direction } = workspace;
  const breaks = useBreakLeft(project, workspace, screen);
  // Findings are the design's own: a direction has none.
  const key = direction ? null : params.get('break');
  const opened = breaks.all.find((f) => f.key === key);
  const page = useMemo(() => opened && pageOf(design, screen, opened), [design, screen, opened?.key]);
  const content = useContent(workspace, screen, look.profile.id, page);
  const condition = conditionIn(design, params);
  const drawn = drawnAt(design, look.viewport, condition);
  return {
    ...breaks,
    opened,
    condition,
    fixture: content.fixture,
    viewport: drawn.viewport,
    conditions: drawn.conditions,
    said: saidOf(content, opened),
    marks: direction ? [] : marksOf(breaks, opened, content.set, condition ?? look.viewport.id),
  };
}

export type BreakLook = ReturnType<typeof useBreakLook>;
