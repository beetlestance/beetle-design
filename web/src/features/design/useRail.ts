/* The one search and filter of a design's Review panel, over Screens, Components and Stylesheet, and
   the sections after Screens with the way through the open one's list. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import type { Folding, More, OneFind } from '../../components/ScreenTree.js';
import { choiceIn, pickChoice, type Choice, type Since, type TreeScreen } from '../../components/screenRows.js';
import { componentSection, toComponent, useComponentRows, useHeld } from './componentSection.js';
import { titleOf } from './model.js';
import { partKey, statesUnder } from './partStands.js';
import { useDesignReview } from './reviewData.js';
import { asGroup, type Found } from './railRows.js';
import type { PageId } from './stylesheet/pages.js';
import { openPage, styleSection, useStyleRows } from './stylesheet/section.js';
import { useQueryChange, type Change } from './view.js';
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

/** The section the link asks for, else that of what is on the stage. */
function openOf(params: URLSearchParams, others: { id: string }[]) {
  const onStage = params.has('style') ? 'stylesheet' : params.has('component') ? 'components' : 'screens';
  const asked = params.get('list') ?? onStage;
  return others.find((s) => s.id === asked)?.id ?? 'screens';
}

/** The sections after Screens, what each lists, and which of them is open. */
function sectionsOf({ components, style }: ReturnType<typeof useOthers>, params: URLSearchParams, found: Found) {
  const listed = { components: componentSection(components.rows, found), stylesheet: styleSection(style.rows, found) };
  const others = [listed.components.section, listed.stylesheet.section].flatMap((s) => s ?? []);
  const open = openOf(params, others);
  const at = open === 'components' ? listed.components : open === 'stylesheet' ? listed.stylesheet : undefined;
  const first = listed.components.found[0]?.onPick ?? listed.stylesheet.found[0]?.onPick;
  return { others, open, steps: at?.steps, first };
}

/** For each part that alone changed states, the way from the screens' list to it. */
function moreOf(
  review: DesignReviewResponse | undefined,
  params: URLSearchParams,
  change: (to: Change) => void,
): More[] {
  const under = statesUnder(review);
  return (review?.parts ?? []).flatMap((ref) => {
    const count = under.get(partKey(ref));
    if (!count) return [];
    const to = ref.kind === 'page' ? openPage(params, ref.name as PageId) : toComponent(ref.name);
    const said = `${count} more changed only by ${titleOf(ref.name)}`;
    return [{ key: partKey(ref), said, onPick: () => change(to) }];
  });
}

export function useRail(workspace: ReadyWorkspace, screens: TreeScreen[], since: Since | undefined) {
  const [params, change] = useQueryChange();
  const [chosen, setChoice] = useHeld<Choice>(choices, workspace.project, 'all');
  const [query, onQuery] = useHeld(searches, workspace.project, '');
  const lists = useOthers(workspace);
  const review = useDesignReview(workspace.project).data;
  const held = since && { ...since, settling: since.settling || lists.settling };
  const choice = choiceIn([...screens, ...lists.rows], chosen, held);
  const { others, open, steps, first } = sectionsOf(lists, params, { choice, query, since: held });
  const sections: Folding | undefined =
    others.length > 0 ? { open, others, onOpen: (id) => change({ list: id }) } : undefined;
  // What is on view stays in the open section's list: else its first match opens.
  const onChoice = (to: Choice) => {
    const rows = lists.rows.filter((r) => r.id === open);
    pickChoice(open === 'screens' ? screens : rows, to, setChoice);
  };
  const find: OneFind = { query, onQuery, rows: lists.rows, first };
  const more = choice === 'changed' ? moreOf(review, params, change) : undefined;
  return { sections, steps, choice, onChoice, since: held, find, more };
}
