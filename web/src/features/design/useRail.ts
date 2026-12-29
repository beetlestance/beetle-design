/* The one search and filter of a design's Review panel, over Screens, Components and Stylesheet, and
   the sections after Screens with the way through the open one's list. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { useNextToApprove } from '../../components/approveNext.js';
import type { Folding, More, OneFind } from '../../components/ScreenTree.js';
import type { Steps } from '../../components/StateSteps.js';
import {
  choiceIn,
  nextState,
  pickChoice,
  type Choice,
  type Since,
  type TreeScreen,
} from '../../components/screenRows.js';
import { componentSection, toComponent, useComponentRows, useHeld } from './componentSection.js';
import { partKey, partsIn, partsSaid, waitingOnParts } from './partStands.js';
import { flowSection, runningOf, useFlowPick } from './flowSection.js';
import { useDesignReview } from './reviewData.js';
import { asGroup, type Found } from './railRows.js';
import type { PageId } from './stylesheet/pages.js';
import type { Play } from './usePlay.js';
import { openPage, styleSection, useStyleRows } from './stylesheet/section.js';
import { useQueryChange, type Change } from './view.js';
import { useBrokenFlows } from './ways.js';
import { useStepMarks } from './useInteractionList.js';
import type { ReadyWorkspace } from './workspace.js';

/* Kept by project, as the panel is made anew from page to page. */
const choices = new Map<string, Choice>();
const searches = new Map<string, string>();

/** The rows of Components and of Stylesheet, and whether one is still being compared. */
function useOthers(workspace: ReadyWorkspace) {
  const components = useComponentRows(workspace);
  const style = useStyleRows(workspace);
  const rows = [...asGroup('components', components.rows), ...asGroup('stylesheet', style.rows)];
  return { components, style, rows, settling: components.settling || style.since?.settling === true };
}

/** The section of what is on the stage. */
const stagedIn = (params: URLSearchParams) =>
  params.has('style') ? 'stylesheet' : params.has('component') ? 'components' : 'screens';

/** The section the link asks for, else that of what is on the stage. */
function openOf(params: URLSearchParams, others: { id: string }[]) {
  const asked = params.get('list') ?? stagedIn(params);
  return others.find((s) => s.id === asked)?.id ?? 'screens';
}

/** The sections after Screens, what each lists, and which of them is open. */
function sectionsOf(
  { components, style }: ReturnType<typeof useOthers>,
  params: URLSearchParams,
  found: Found,
  flows: ReturnType<typeof flowSection>,
) {
  const listed = { components: componentSection(components.rows, found), stylesheet: styleSection(style.rows, found) };
  const others = [flows?.section, listed.components.section, listed.stylesheet.section].flatMap((s) => s ?? []);
  const open = openOf(params, others);
  const stepped: Record<string, { steps: Steps } | undefined> = { ...listed, flows };
  const steps = stepped[open]?.steps;
  const first = [flows?.first, listed.components.found[0]?.onPick, listed.stylesheet.found[0]?.onPick].find(Boolean);
  const on = stagedIn(params);
  // What is approved is on the stage, whichever section is open.
  const next = on === 'screens' ? undefined : listed[on].next;
  return { others, open, steps, first, next, onPart: on !== 'screens' };
}

/** One way from the end of the screens' list to the states that wait on parts instead: it opens the
    first of those parts not yet approved, in the order their sections list them. */
function moreOf(
  review: DesignReviewResponse | undefined,
  { components, style }: ReturnType<typeof useOthers>,
  params: URLSearchParams,
  change: (to: Change) => void,
): More[] {
  const waiting = waitingOnParts(review);
  if (waiting.length === 0) return [];
  const { by, needs } = partsIn(waiting);
  const open = new Set(needs.map(partKey));
  const asked = (kind: 'component' | 'page', name: string) => open.has(partKey({ kind, name }));
  const component = components.rows.flatMap((r) => r.names).find((name) => asked('component', name));
  const page = style.rows.find((r) => asked('page', r.key))?.key;
  const onPick = () => {
    if (component !== undefined) change(toComponent(component));
    else if (page !== undefined) change(openPage(params, page as PageId));
  };
  return [{ key: 'parts', said: `${waiting.length} more changed only by ${partsSaid(by)}`, onPick }];
}

/** `play` while it is on: the running flow is its. `states` are the screens' states, which the flows
    go by; `screens` may list Play's interactions instead. */
export function useRail(
  workspace: ReadyWorkspace,
  screens: TreeScreen[],
  since: Since | undefined,
  play: Play | undefined,
  states: TreeScreen[] = screens,
) {
  const [params, change] = useQueryChange();
  const [chosen, setChoice] = useHeld<Choice>(choices, workspace.project, 'all');
  const [query, onQuery] = useHeld(searches, workspace.project, '');
  const lists = useOthers(workspace);
  const review = useDesignReview(workspace.project).data;
  const held = since && { ...since, settling: since.settling || lists.settling };
  const choice = choiceIn([...screens, ...lists.rows], chosen, held);
  const pickFlow = useFlowPick(workspace, play);
  const broken = useBrokenFlows(workspace.project, workspace.design);
  const running = runningOf(play);
  const marks = useStepMarks(workspace, running);
  const flows = flowSection(workspace.design, {
    screens: states,
    choice,
    query,
    running,
    broken,
    marks,
    onPick: pickFlow,
  });
  const found = { choice, query, since: held };
  const { others, open, steps, first, next, onPart } = sectionsOf(lists, params, found, flows);
  useNextToApprove((onPart ? next : nextState(screens, choice, query))?.onPick);
  const sections: Folding | undefined =
    others.length > 0 ? { open, others, onOpen: (id) => change({ list: id }) } : undefined;
  // What is on view stays in the open section's list: else its first match opens.
  const onChoice = (to: Choice) => {
    const rows = lists.rows.filter((r) => r.id === open);
    pickChoice(open === 'screens' ? screens : rows, to, setChoice);
  };
  const find: OneFind = { query, onQuery, rows: lists.rows, first };
  // The way to the parts is from the states' list.
  const more = choice === 'changed' && states === screens ? moreOf(review, lists, params, change) : undefined;
  return { sections, steps, choice, onChoice, since: held, find, more };
}
