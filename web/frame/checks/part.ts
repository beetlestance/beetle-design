/* What a reader sees of a broken element: its text, what holds it and how many lines it takes, so
   a finding can say "999 does not fit its round badge" of the page itself. */
import type { Part } from '../protocol.js';
import { rectOf, styleOf } from './measures.js';
import { isDrawn } from './spill.js';
import { linesOf } from './visible.js';
import { splitWord } from './words.js';

const TEXT = 40;
/** Larger than this is a card or a panel, not a badge. */
const BADGE_HEIGHT = 64;
/** A badge or button that holds the text is at most this far above it. */
const UP = 2;

/** A circle or nearly so; a pill is not one. */
const isRound = (el: Element) => {
  const radius = styleOf(el).borderTopLeftRadius;
  const { width, height } = rectOf(el);
  if (width > height * 1.3) return false;
  return radius.endsWith('%') ? parseFloat(radius) >= 40 : parseFloat(radius) >= 0.4 * width;
};

function boxOf(element: Element): Part['box'] {
  let at: Element | null = element;
  for (let up = 0; at && up <= UP; up += 1, at = at.parentElement) {
    const painted = isDrawn(styleOf(at)) && rectOf(at).height <= BADGE_HEIGHT;
    if (painted && isRound(at)) return 'round badge';
    if (at.matches('button, [role="button"]')) return 'button';
    if (painted && parseFloat(styleOf(at).borderTopLeftRadius) >= 3) return 'badge';
  }
  return null;
}

/** Lines the element and what it holds write on. */
function linesIn(element: Element): number {
  const tops = [element, ...element.querySelectorAll('*')]
    .flatMap((el) => linesOf(el).map((line) => (line.top + line.bottom) / 2))
    .sort((a, b) => a - b);
  return tops.filter((top, i) => i === 0 || top - (tops[i - 1] as number) > 4).length;
}

export function partOf(element: Element): Part | null {
  const said = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (!said) return null;
  const text = said.length > TEXT ? `${said.slice(0, TEXT - 1)}…` : said;
  return { text, box: boxOf(element), lines: linesIn(element), split: splitWord(element) ?? null };
}
