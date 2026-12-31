/* Shapes that long content pushes out of form: a picture or avatar squeezed, a badge on two lines. */
import { declared, designRules } from '../fix/declared.js';
import type { Level } from '../protocol.js';
import { kept, rectOf, styleOf } from './measures.js';
import { shownElements } from './problem.js';
import { textNodes } from './visible.js';

export interface Found {
  element: Element;
  other?: Element | undefined;
  happens: string;
  /** Where it is worse, or less bad, than its rule usually is. */
  level?: Level;
}

const px = (n: number) => `${Math.round(n)} px`;
const sizeSaid = ({ width, height }: DOMRect) => `${px(width)} wide and ${px(height)} high`;

/** Past this it is more than a picture or an avatar. */
const SMALL = 128;

/** Narrower, against what it should be, than this is seen. */
const SQUEEZED = 0.85;

const text = (el: Element) => (el.textContent ?? '').trim();

/** A circle or nearly so, holding at most initials. */
function isRound(el: Element): boolean {
  const { width, height } = rectOf(el);
  const radius = styleOf(el).borderTopLeftRadius;
  const share = radius.endsWith('%') ? parseFloat(radius) / 100 : parseFloat(radius) / Math.min(width, height);
  return share >= 0.4 && [...text(el)].length <= 3 && [...el.children].every((c) => c.matches('img, svg, span'));
}

const isPainted = (el: Element) => {
  const { backgroundColor, backgroundImage, borderTopWidth } = styleOf(el);
  return (
    el.matches('img') ||
    backgroundImage !== 'none' ||
    backgroundColor !== 'rgba(0, 0, 0, 0)' ||
    borderTopWidth !== '0px'
  );
};

/** The width over the height its picture has of its own; undefined for a box. */
function ownShape(el: Element): number | undefined {
  if (el instanceof HTMLImageElement) {
    if (styleOf(el).objectFit !== 'fill' || !el.naturalHeight) return undefined;
    return el.naturalWidth / el.naturalHeight;
  }
  if (el instanceof SVGSVGElement) {
    const box = el.viewBox.baseVal;
    return box && box.height ? box.width / box.height : undefined;
  }
  return undefined;
}

function isSquashed(el: Element): boolean {
  const { width, height } = rectOf(el);
  if (height < 8 || height > SMALL || width > SMALL || styleOf(el).visibility !== 'visible') return false;
  const shape = ownShape(el);
  if (shape !== undefined && width / height < shape * SQUEEZED) return true;
  return isRound(el) && isPainted(el) && width < height * SQUEEZED && !hugs(el);
}

/** A round-cornered chip sized by its words is narrow because they are short, not because it is
    squeezed: nobody gave it a width to lose. */
function hugs(el: Element): boolean {
  if (!text(el)) return false;
  const rules = kept('design rules', document.body, designRules);
  return ['width', 'min-width', 'flex-basis'].every((property) => declared(rules, el, property) === undefined);
}

/** Pictures squeezed to nothing are not among what is shown, so they are looked for apart. */
export function squashed(): Found[] {
  const all = new Set([...shownElements(), ...document.body.querySelectorAll('img, svg')]);
  return [...all]
    .filter((el) => rectOf(el).height > 0 && isSquashed(el))
    .map((element) => ({ element, happens: `It is squeezed to ${sizeSaid(rectOf(element))}.` }));
}

/** The lines a text node is on. */
function linesIn(node: Text): number {
  const range = document.createRange();
  range.selectNodeContents(node);
  const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top);
  return tops.sort((a, b) => a - b).filter((top, i) => i === 0 || top - (tops[i - 1] as number) > 4).length;
}

const textsIn = (el: Element): Text[] => [...textNodes(el), ...[...el.children].flatMap(textsIn)];

const BADGE_TEXT = 40;

/** A box as wide as what holds it is a block of text, not a badge that hugs its words. */
function fills(el: Element): boolean {
  if (!el.parentElement) return false;
  const holder = styleOf(el.parentElement);
  const inside = el.parentElement.clientWidth - parseFloat(holder.paddingLeft) - parseFloat(holder.paddingRight);
  return rectOf(el).width >= inside * 0.9;
}

/** Painted, with round corners and little space above and below. */
function isChip(el: Element): boolean {
  const style = styleOf(el);
  if (!isPainted(el) || parseFloat(style.borderTopLeftRadius) < 3) return false;
  if (parseFloat(style.paddingTop) > 6 || parseFloat(style.paddingBottom) > 6) return false;
  return el.querySelector('div, p, ul, li, table') === null && !fills(el);
}

/** A small painted or bordered round-cornered box with a few words, or a button drawn as one (not a
    button that reads as a link): one piece of text in either, so not a row of a menu. */
function isBadge(el: Element): boolean {
  // Its own look first: reading all inside every element of a large page is what takes long.
  if (!(el.matches('button, [role="button"]') && isPainted(el)) && !isChip(el)) return false;
  const words = text(el);
  return words !== '' && words.length <= BADGE_TEXT && !el.matches('pre, code') && textsIn(el).length === 1;
}

export function wrappedBadges(): Found[] {
  return shownElements()
    .filter((el) => isBadge(el) && textsIn(el).some((node) => linesIn(node) > 1))
    .map((element) => ({ element, happens: `“${text(element)}” is on more than one line.` }));
}
