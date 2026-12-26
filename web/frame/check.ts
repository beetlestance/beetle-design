/* The check frame's one script: the live frame's runtime with the checks, so axe-core loads only
   where checks run. It reads the rendered page (DOM and computed styles), never the source. */
import { accessibility } from './checks/accessibility.js';
import { clipping } from './checks/clipping.js';
import { looked } from './checks/look.js';
import { lettersCut } from './checks/words.js';
import { formatting } from './checks/formatting.js';
import { once } from './checks/measures.js';
import { overflow } from './checks/overflow.js';
import { overlap } from './checks/overlap.js';
import { gather, type Problem } from './checks/problem.js';
import { stillMoving } from './checks/reduced.js';
import { readStyles } from './checks/styles.js';
import { styleTokens } from './checks/styleTokens.js';
import { spill } from './checks/spill.js';
import { computedTokens, statusTones, tokenDrift } from './checks/tokens.js';
import { explain } from './fix/explain.js';
import { listen } from './listen.js';
import type { LoadPayload } from './protocol.js';

/** `styles`: also read what the drawing uses, for Styles in use. */
async function check(payload: LoadPayload, colourOnly: boolean, styles: boolean) {
  const problems: Problem[] = await accessibility(colourOnly);
  // It puts an element on the page for a moment, so it comes before anything is measured.
  const tokens = computedTokens(payload);
  const given = styles ? styleTokens(payload) : undefined;
  // It changes what the page's styles answer for a moment, and puts them back.
  if (!colourOnly) problems.push(...stillMoving());
  return once(() => {
    problems.push(...statusTones(tokens), ...tokenDrift(colourOnly, tokens));
    if (!colourOnly) {
      const clipped = clipping();
      problems.push(...formatting(), ...overflow(), ...clipped, ...lettersCut(clipped), ...spill(), ...overlap());
    }
    const found = gather(problems, payload.screenPath);
    return given ? { ...found, styles: readStyles(given, payload.screenPath, colourOnly) } : found;
  });
}

listen({ check, looked, explain });
