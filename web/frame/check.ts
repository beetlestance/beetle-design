/* The check frame's one script: the live frame's runtime with the checks, so axe-core loads only
   where checks run. It reads the rendered page (DOM and computed styles), never the source. */
import { accessibility } from './checks/accessibility.js';
import { commonProblems, looked } from './checks/look.js';
import { once } from './checks/measures.js';
import { overflow } from './checks/overflow.js';
import { gather, type Problem } from './checks/problem.js';
import { stillMoving } from './checks/reduced.js';
import { readStyles } from './checks/styles.js';
import { styleTokens } from './checks/styleTokens.js';
import { computedTokens, statusTones, tokenDrift } from './checks/tokens.js';
import { explain } from './fix/explain.js';
import { listen } from './listen.js';
import type { Checked, CheckWanted, LoadPayload } from './protocol.js';

async function check(payload: LoadPayload, { colourOnly, baseline, cleanText, styles }: CheckWanted): Promise<Checked> {
  const problems: Problem[] = await accessibility(colourOnly);
  // It puts an element on the page for a moment, so it comes before anything is measured.
  const tokens = computedTokens(payload);
  const given = styles ? styleTokens(payload) : undefined;
  // It changes what the page's styles answer for a moment, and puts them back.
  if (!colourOnly) problems.push(...stillMoving());
  return once(() => {
    problems.push(...statusTones(tokens), ...tokenDrift(colourOnly, tokens));
    if (!colourOnly) {
      const { text, layout } = commonProblems(cleanText);
      problems.push(...text, ...overflow(), ...layout);
    }
    const checked: Checked = gather(problems, payload.screenPath);
    if (given) checked.styles = readStyles(given, payload.screenPath, colourOnly);
    if (baseline) checked.baseline = looked(payload.screenPath).findings;
    return checked;
  });
}

listen({ check, looked, explain });
