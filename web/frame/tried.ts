/* What a page with one content value changed is answered with: the element that shows the value, and
   what the checks that depend on content say. The app tells what is new (features/design/trying). */
import { beside } from './checks/beside.js';
import { clipping } from './checks/clipping.js';
import { formatting } from './checks/formatting.js';
import { once } from './checks/measures.js';
import { overflow } from './checks/overflow.js';
import { overlap } from './checks/overlap.js';
import { anchorOf, gather, isShown } from './checks/problem.js';
import { spill } from './checks/spill.js';
import type { FrameFinding, Anchor, TriedKey } from './protocol.js';

const binds = (el: Element, key: string) =>
  [...el.attributes].some((a) => /^data-(k|v|each|bind-.+)$/.test(a.name) && a.value === key);

/** The first element on screen that shows the key, by the nearest one with an id. */
function subjectOf({ list, key }: TriedKey): Element | undefined {
  const inside = list === null ? 'body *' : `[data-each="${CSS.escape(list)}"] *`;
  return [...document.querySelectorAll(inside)]
    .filter((el) => binds(el, key))
    .flatMap((el) => el.closest('[data-id]') ?? [])
    .find(isShown);
}

type Tried = { subject: Anchor | null; findings: FrameFinding[]; dropped: number };

function changedPage(screenPath: string, key: TriedKey): Tried {
  const subject = subjectOf(key);
  const problems = [...spill(), ...overflow('innermost'), ...clipping(), ...overlap(), ...formatting()];
  if (subject) problems.push(...beside(subject));
  return { subject: subject ? anchorOf(subject, screenPath) : null, ...gather(problems, screenPath) };
}

/** Every check of one look shares what it measures. */
export const tried = (screenPath: string, key: TriedKey): Tried => once(() => changedPage(screenPath, key));
