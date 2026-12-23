/* The check frame's one script: the live frame's runtime with the checks, so axe-core loads only
   where checks run. It reads the rendered page (DOM and computed styles), never the source. */
import { accessibility } from './checks/accessibility.js';
import { clipping } from './checks/clipping.js';
import { formatting } from './checks/formatting.js';
import { overflow } from './checks/overflow.js';
import { overlap } from './checks/overlap.js';
import { gather, type Problem } from './checks/problem.js';
import { statusTones, tokenDrift } from './checks/tokens.js';
import { listen } from './listen.js';

listen(async (payload, colourOnly) => {
  const problems: Problem[] = await accessibility(colourOnly);
  problems.push(...statusTones(payload), ...tokenDrift(colourOnly, payload));
  if (!colourOnly) problems.push(...formatting(), ...overflow(), ...clipping(), ...overlap());
  return gather(problems, payload.screenPath);
});
