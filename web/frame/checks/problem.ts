/* A problem as a check meets it, and how problems become the findings the viewer is told. */
import { FINDINGS_MAX, SEVERITIES, TEXT_MAX, type CheckName, type FrameFinding, type Severity } from '../protocol.js';
import { anchorFor, baseId, finder, rowIndex } from '../address.js';
import { inactive } from '../seen-boxes.js';
import { kept, rectOf, styleOf } from './measures.js';

export interface Problem {
  check: CheckName;
  rule: string;
  severity: Severity;
  element: Element;
  /** The second of two that meet. */
  other?: Element;
  message: string;
  found: string;
}

/** What a closed `<details>` holds has boxes though nobody sees it: `checkVisibility` knows. */
export const isShown = (el: Element): boolean =>
  kept('shown', el, () => {
    const r = rectOf(el);
    return r.width > 0 && r.height > 0 && styleOf(el).visibility === 'visible' && el.checkVisibility();
  });

// Keep the full tree for selectors and accessible names. Skip a whole
// branch only when its root is explicitly suppressed by the state binder.
export function visibleBody(insideSvg: boolean): Element[] {
  const elements: Element[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node instanceof HTMLElement && inactive(node)) return NodeFilter.FILTER_REJECT;
      if (!insideSvg && node.parentElement?.localName === 'svg') return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node as Element;
    if (isShown(el)) elements.push(el);
  }
  return elements;
}

/** Every element a reader can see, but the insides of a drawing. */
export const shownElements = (): Element[] => kept('all', document.body, () => visibleBody(false));

const cut = (text: string) => (text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX - 1)}…` : text);

export function anchorOf(el: Element, screenPath: string): FrameFinding['anchor'] {
  const named = el.closest('[data-id]');
  return named && baseId(named) ? anchorFor(named, screenPath) : null;
}

/** Which of its anchor's copies on screen is meant, for an element in a list's row, counted as
    `rectsOf` counts them (marks.ts). */
function copyIn(find: ReturnType<typeof finder>, el: Element, anchor: FrameFinding['anchor']): number | undefined {
  const named = el.closest('[data-id]');
  if (!anchor || !named || rowIndex(named) === undefined) return undefined;
  const at = find(anchor).filter((one) => {
    const { width, height } = rectOf(one);
    return width > 0 && height > 0;
  });
  const copy = at.indexOf(named);
  return copy < 0 ? undefined : copy;
}

const rank = (p: Problem) => SEVERITIES.indexOf(p.severity);

/** Equal problems on one element, or on the copies of a list's row, are one finding, which names
    the copy where only one has it. Over the limit, the least severe are dropped and counted. */
export function gather(problems: Problem[], screenPath: string): { findings: FrameFinding[]; dropped: number } {
  const out = new Map<string, FrameFinding>();
  const find = finder(document.body, screenPath);
  for (const { element, message, found, check, rule, severity } of [...problems].sort((a, b) => rank(a) - rank(b))) {
    const rest = { check, rule, severity };
    const anchor = anchorOf(element, screenPath);
    const key = JSON.stringify([rest.rule, anchor, message]);
    const row = copyIn(find, element, anchor);
    const seen = out.get(key);
    if (seen) {
      seen.count += 1;
      if (seen.anchor && seen.anchor.row !== row) delete seen.anchor.row;
    } else {
      const at = anchor && row !== undefined ? { ...anchor, row } : anchor;
      out.set(key, { ...rest, anchor: at, message: cut(message), found: cut(found), count: 1 });
    }
  }
  const all = [...out.values()];
  return { findings: all.slice(0, FINDINGS_MAX), dropped: Math.max(0, all.length - FINDINGS_MAX) };
}
