/* A problem as a check meets it, and how problems become the findings the viewer is told. */
import { FINDINGS_MAX, SEVERITIES, TEXT_MAX, type CheckName, type FrameFinding, type Severity } from '../protocol.js';
import { FILE } from '../render.js';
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

export const isShown = (el: Element): boolean =>
  kept('shown', el, () => {
    const r = rectOf(el);
    return r.width > 0 && r.height > 0 && styleOf(el).visibility === 'visible';
  });

/** Every element a reader can see, but the insides of a drawing. */
export const shownElements = (): Element[] =>
  kept('all', document.body, () => [...document.body.querySelectorAll('*:not(svg *)')].filter(isShown));

const cut = (text: string) => (text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX - 1)}…` : text);

export function anchorOf(el: Element, screenPath: string): FrameFinding['anchor'] {
  const named = el.closest('[data-id]');
  const id = named?.getAttribute('data-id')?.split('.')[0];
  return named && id ? { file: named.getAttribute(FILE) ?? screenPath, id } : null;
}

const rank = (p: Problem) => SEVERITIES.indexOf(p.severity);

/** Equal problems on one element, or on the copies of a list's row, are one finding. Over the
    limit, the least severe are dropped and counted. */
export function gather(problems: Problem[], screenPath: string): { findings: FrameFinding[]; dropped: number } {
  const out = new Map<string, FrameFinding>();
  for (const { element, message, found, check, rule, severity } of [...problems].sort((a, b) => rank(a) - rank(b))) {
    const rest = { check, rule, severity };
    const anchor = anchorOf(element, screenPath);
    const key = JSON.stringify([rest.rule, anchor, message]);
    const seen = out.get(key);
    if (seen) seen.count += 1;
    else out.set(key, { ...rest, anchor, message: cut(message), found: cut(found), count: 1 });
  }
  const all = [...out.values()];
  return { findings: all.slice(0, FINDINGS_MAX), dropped: Math.max(0, all.length - FINDINGS_MAX) };
}
