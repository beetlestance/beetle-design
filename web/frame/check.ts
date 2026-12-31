/* The worker reads the rendered DOM and computed styles for Checks and Styles in use. */
import { still } from './still.js';
import { laps } from './laps.js';
import { accessibility } from './checks/accessibility.js';
import { commonProblems, looked } from './checks/look.js';
import { once } from './checks/measures.js';
import { built } from './checks/built.js';
import { overflow } from './checks/overflow.js';
import { gather, type Problem } from './checks/problem.js';
import { stillMoving } from './checks/reduced.js';
import { readStyles } from './checks/styles.js';
import { styleTokens } from './checks/styleTokens.js';
import { computedTokens, statusTones, tokenDrift } from './checks/tokens.js';
import { explain } from './fix/explain.js';

import type { Checked, CheckWanted, LoadPayload } from './protocol.js';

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
  let nameTokens: (() => void) | undefined;
  const result = once(() => {
    problems.push(...statusTones(tokens), ...tokenDrift(colourOnly, tokens));
    lap('tokens');
    if (!colourOnly) {
      const { text, layout } = commonProblems(cleanText);
      problems.push(...text, ...overflow(), ...layout, ...built());
    }
    lap('layout');
    const checked: Checked = gather(problems, payload.screenPath);
    lap('gather');
    if (given) {
      const { reading, name } = readStyles(given, payload, colourOnly);
      checked.styles = reading;
      nameTokens = name;
    }
    lap('styles');
    if (baseline) checked.baseline = looked(payload.screenPath).findings;
    lap('baseline');
    return { ...checked, took };
  });
  // It changes the page, so it comes after the last thing read of it.
  nameTokens?.();
  lap('styles');
  // Motion checks temporarily restore transitions. A picture is optional:
  // keep the findings even if an image or animation hasn't settled.
  if ([...document.images].every((image) => image.complete)) {
    try {
      still(true).held();
      return { ...result, previewReady: true };
    } catch {
      return result;
    }
  }
  return result;
}

export const checkPage = { check, looked, explain };
