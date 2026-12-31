/* axe-core over the rendered page: the WCAG 2.2 A and AA rules. */
import axe from 'axe-core';
import { anchorFor } from '../address.js';
import type { Severity } from '../protocol.js';
import { withoutHiddenInsides } from './hiddenParts.js';
import { rectOf, styleOf } from './measures.js';
import type { Problem } from './problem.js';
import { across, branch, commonOf, down, edgesOf, seen } from './visible.js';

const SEVERITY: Record<string, Severity> = {
  critical: 'error',
  serious: 'error',
  moderate: 'warning',
  minor: 'notice',
};

const RULES: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
};
const COLOUR: axe.RunOptions = { runOnly: { type: 'rule', values: ['color-contrast'] } };

// A finding says what a rule's check says, never the element's markup, which axe would write out for
// every element a rule tries, those it passes too.
axe.configure({ noHtml: true });

interface Contrast {
  contrastRatio: number;
  expectedContrastRatio: string;
  fgColor: string;
  bgColor: string;
}

const isContrast = (data: unknown): data is Contrast =>
  typeof data === 'object' && data !== null && 'contrastRatio' in data && 'expectedContrastRatio' in data;

/** What was measured, in our words where axe gives numbers, else in axe's. */
function said(rule: axe.Result, node: axe.NodeResult): { message: string; found: string } {
  const data: unknown = node.any[0]?.data;
  if (rule.id === 'color-contrast' && isContrast(data))
    return {
      message: `Text contrast is ${data.contrastRatio}:1; it needs ${data.expectedContrastRatio}.`,
      found: `${data.fgColor} on ${data.bgColor}`,
    };
  const checks = [...node.all, ...node.any, ...node.none].map((c) => c.message);
  return { message: `${rule.help}.`, found: checks[0] ?? elementOf(node).localName };
}

// The audit is confined to this document. Keep references while the hidden
// branches are pruned instead of generating selectors and querying them again.
const elementOf = (node: { element?: Element }): Element => node.element ?? document.body;

/** The room WCAG 2.2 asks for around a target. */
const ROOM = 24;

/** What shows of an element beside another: cut by whatever hides or scrolls it and not the other. */
function beside(el: Element, other: Element) {
  const { left, top, right, bottom } = rectOf(el);
  const edges = edgesOf(el).filter((edge) => !edge.element.contains(other));
  return seen({ left, top, right, bottom }, edges);
}

const stays = (el: Element, top: Element) => branch(el, top).some((e) => /^(sticky|fixed)$/.test(styleOf(e).position));

/** Whether something around it can be scrolled, the page included. */
const scrolls = (el: Element) =>
  [document.documentElement, ...edgesOf(el).flatMap((e) => (e.y === 'scrolled' ? [e.element] : []))].some(
    (e) => e.scrollHeight > e.clientHeight,
  );

/** One moves under the other as its list scrolls: a row under the list's sticky foot. */
function passes(a: Element, b: Element): boolean {
  const common = commonOf(a, b);
  const [one, two] = [stays(a, common), stays(b, common)];
  return one !== two && scrolls(one ? b : a);
}

function meet(a: Element, b: Element): boolean {
  if (passes(a, b)) return false;
  const [one, two] = [beside(a, b), beside(b, a)];
  return one !== undefined && two !== undefined && across(one, two) > -ROOM && down(one, two) > -ROOM;
}

/** axe measures a target against its neighbours without what a scrolling list hides: a button
    scrolled away under the list's foot is not covered by the foot. One of the two measures (its
    size, the space around it) is enough to pass. */
const scrolledAway = (node: axe.NodeResult): boolean =>
  node.any.some(({ relatedNodes = [] }) => {
    const near = relatedNodes.map(elementOf);
    return near.length > 0 && !near.some((other) => meet(elementOf(node), other));
  });

/** What opens over a page and closes again, by its role. */
const POPUP =
  'dialog, [popover], [role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [role="tooltip"]';
const CONTROLS = 'a[href], button, input, select, textarea, [tabindex], [role="option"], [role^="menuitem"]';

const outOfFlow = (el: Element) => /^(absolute|fixed)$/.test(styleOf(el).position);

/** Whether `over` lies on `target` as part of a popup: out of the flow, apart from the target, with
    a popup's role or as a surface that holds several controls. A lone control laid on another is its
    neighbour. */
function popup(over: Element, target: Element): boolean {
  const held = branch(over, commonOf(over, target));
  const role = held.some(outOfFlow) && held.some((el) => el.matches(POPUP));
  return role || held.slice(1).some((el) => outOfFlow(el) && el.querySelectorAll(CONTROLS).length > 1);
}

/** A target large enough by its own box that only a popup makes smaller: it is pressed once that is
    closed, and WCAG 2.5.8 is about its own size and spacing. */
function underPopup(node: axe.NodeResult): boolean {
  const target = elementOf(node);
  const { width, height } = rectOf(target);
  const over = node.any.find((check) => check.id === 'target-size')?.relatedNodes?.map(elementOf) ?? [];
  return width >= ROOM && height >= ROOM && over.length > 0 && over.every((other) => popup(other, target));
}

/** A part on its component's own page (sampleBoards.ts) stands alone: the menu, list or tabs its role
    belongs in are the screen's, where the rule still holds. */
const alone = (el: Element): boolean => {
  const named = el.closest('[data-id]');
  return named !== null && /^bdk\d+\//.test(anchorFor(named, '').id);
};

const excused = (rule: string, node: axe.NodeResult): boolean =>
  rule === 'target-size'
    ? scrolledAway(node) || underPopup(node)
    : rule === 'aria-required-parent' && alone(elementOf(node));

/** Resolve target spacing while the audited layout is still in place. */
async function found(colourOnly: boolean): Promise<Problem[]> {
  const result = await axe.run(document, {
    ...(colourOnly ? COLOUR : RULES),
    resultTypes: ['violations'],
    iframes: false,
    elementRef: true,
    selectors: false,
  });
  return result.violations.flatMap((rule) =>
    rule.nodes
      .filter((node) => !excused(rule.id, node))
      .map((node) => ({
        check: 'Accessibility' as const,
        rule: rule.id,
        severity: SEVERITY[node.impact ?? rule.impact ?? ''] ?? 'warning',
        element: elementOf(node),
        ...said(rule, node),
      })),
  );
}

export const accessibility = (colourOnly: boolean, took: Record<string, number>): Promise<Problem[]> =>
  withoutHiddenInsides(() => found(colourOnly), took);
