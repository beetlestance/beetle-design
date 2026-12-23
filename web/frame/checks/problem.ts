/* A problem as a check meets it, and how problems become the findings the viewer is told. */
import { FINDINGS_MAX, TEXT_MAX, type CheckName, type FrameFinding, type Severity } from '../protocol.js';
import { FILE } from '../render.js';

export interface Problem {
  check: CheckName;
  rule: string;
  severity: Severity;
  element: Element;
  message: string;
  found: string;
}

export const isShown = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility === 'visible';
};

/** Every element a reader can see, but the insides of a drawing. */
export const shownElements = () => [...document.body.querySelectorAll('*:not(svg *)')].filter(isShown);

const cut = (text: string) => (text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX - 1)}…` : text);

function anchorOf(el: Element, screenPath: string): FrameFinding['anchor'] {
  const named = el.closest('[data-id]');
  const id = named?.getAttribute('data-id')?.split('.')[0];
  return named && id ? { file: named.getAttribute(FILE) ?? screenPath, id } : null;
}

/** Equal problems on one element, or on the copies of a list's row, are one finding. */
export function gather(problems: Problem[], screenPath: string): FrameFinding[] {
  const out = new Map<string, FrameFinding>();
  for (const { element, message, found, ...rest } of problems) {
    const anchor = anchorOf(element, screenPath);
    const key = JSON.stringify([rest.rule, anchor, message]);
    const seen = out.get(key);
    if (seen) seen.count += 1;
    else if (out.size < FINDINGS_MAX)
      out.set(key, { ...rest, anchor, message: cut(message), found: cut(found), count: 1 });
  }
  return [...out.values()];
}
