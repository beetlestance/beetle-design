/* The check frame's one script: the live frame's runtime with the checks, so axe-core loads only
   where checks run. It reads the rendered page (DOM and computed styles), never the source. */
import { accessibility } from './checks/accessibility.js';
import { commonProblems, looked } from './checks/look.js';
import { once } from './checks/measures.js';
import { overflow } from './checks/overflow.js';
import { gather, type Problem } from './checks/problem.js';
import { stillMoving } from './checks/reduced.js';
import { computedTokens, statusTones, tokenDrift } from './checks/tokens.js';
import { explain } from './fix/explain.js';
import { listen } from './listen.js';
import type { LoadPayload } from './protocol.js';

async function check(payload: LoadPayload, colourOnly: boolean, baseline: boolean, cleanText: boolean) {
  const problems: Problem[] = await accessibility(colourOnly);
  // It puts an element on the page for a moment, so it comes before anything is measured.
  const tokens = computedTokens(payload);
  // It changes what the page's styles answer for a moment, and puts them back.
  if (!colourOnly) problems.push(...stillMoving());
  return once(() => {
    problems.push(...statusTones(tokens), ...tokenDrift(colourOnly, tokens));
    if (!colourOnly) {
      const { text, layout } = commonProblems(cleanText);
      problems.push(...text, ...overflow(), ...layout);
    }
    const checked = gather(problems, payload.screenPath);
    return baseline ? { ...checked, baseline: looked(payload.screenPath).findings } : checked;
  });
}

listen({ check, looked, explain });
