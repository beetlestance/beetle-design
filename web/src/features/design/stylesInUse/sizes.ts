/* The sizes a design's styles react to: the widths its media and container rules turn at, each with
   how many rules turn there. */
import type { Design } from '../model.js';

export interface Turn {
  px: number;
  rules: number;
}

/** "(max-width: 760px)", "(width < 1240px)": which side of the width, and the width. */
const WIDTH = /(min-width|max-width|width\s*[<>]=?)\s*:?\s*([\d.]+)(px|r?em)/g;

interface Found {
  px: number;
  /** A lower bound, `min-width`. */
  from: boolean;
  rules: number;
}

const textsOf = (design: Design) => {
  const own = [...Object.values(design.components), ...Object.values(design.html)].flatMap((markup) =>
    [...markup.matchAll(/<style[^>]*>([^]*?)<\/style>/g)].map((m) => m[1] as string),
  );
  return [design.css, ...own];
};

/** The widths a rule's condition turns at; a rule without one has none. */
function widthsOf(rule: CSSRule, rules: number): Found[] {
  if (rule instanceof CSSStyleRule) return [];
  const condition = (rule as Partial<CSSMediaRule>).conditionText ?? '';
  return [...condition.matchAll(WIDTH)].map(([, side = '', width = '', unit]) => ({
    px: Number(width) * (unit === 'px' ? 1 : 16),
    from: side.startsWith('min') || side.includes('>'),
    rules,
  }));
}

function walk(rules: CSSRuleList, into: Found[]) {
  for (const rule of rules) {
    const inner = (rule as { cssRules?: CSSRuleList }).cssRules;
    into.push(...widthsOf(rule, inner?.length ?? 0));
    if (inner) walk(inner, into);
  }
}

export function turnsOf(design: Design): Turn[] {
  const found: Found[] = [];
  for (const text of textsOf(design)) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    walk(sheet.cssRules, found);
  }
  const ends = new Set(found.filter((f) => !f.from).map((f) => f.px));
  const turns = new Map<number, number>();
  for (const { px, from, rules } of found) {
    // "From 761" and "up to 760" turn at the same width.
    const at = from && ends.has(px - 1) ? px - 1 : Math.round(px);
    turns.set(at, (turns.get(at) ?? 0) + rules);
  }
  return [...turns].map(([px, rules]) => ({ px, rules })).sort((a, b) => a.px - b.px);
}
