/* The worker reads the rendered DOM and computed styles after comparison. */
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

import type { Checked, CheckWanted, LoadPayload } from './protocol.js';

/** Time since the last lap, put on a name. */
function laps() {
  const took: Record<string, number> = {};
  let last = performance.now();
  const lap = (name: string) => {
    const now = performance.now();
    took[name] = (took[name] ?? 0) + now - last;
    last = now;
  };
  return { took, lap };
}

async function check(payload: LoadPayload, { colourOnly, baseline, cleanText, styles }: CheckWanted): Promise<Checked> {
  const { took, lap } = laps();
  const problems: Problem[] = await accessibility(colourOnly, took);
  lap('accessibility');
  // It puts an element on the page for a moment, so it comes before anything is measured.
  const tokens = computedTokens(payload);
  const given = styles ? styleTokens(payload) : undefined;
  lap('tokens');
  // It changes what the page's styles answer for a moment, and puts them back.
  if (!colourOnly) problems.push(...stillMoving());
  lap('motion');
  return once(() => {
    problems.push(...statusTones(tokens), ...tokenDrift(colourOnly, tokens));
    lap('tokens');
    if (!colourOnly) {
      const { text, layout } = commonProblems(cleanText);
      problems.push(...text, ...overflow(), ...layout);
    }
    lap('layout');
    const checked: Checked = gather(problems, payload.screenPath);
    lap('gather');
    if (given) checked.styles = readStyles(given, payload.screenPath, colourOnly);
    lap('styles');
    if (baseline) checked.baseline = looked(payload.screenPath).findings;
    lap('baseline');
    return { ...checked, took };
  });
}

export const checkPage = { check, looked, explain };
