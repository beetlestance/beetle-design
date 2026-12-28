import { mayUseContents } from '../seen-boxes.js';

export const sheets = () => [...document.styleSheets, ...document.adoptedStyleSheets];

/** Every rule under these, the ones in groups too. */
export function* rulesOf(rules: CSSRuleList): Generator<CSSRule> {
  for (const rule of rules) {
    yield rule;
    if ('cssRules' in rule && !(rule instanceof CSSKeyframesRule)) yield* rulesOf(rule.cssRules as CSSRuleList);
  }
}

interface Index {
  visibility: CSSRule[];
  media: MediaList[];
  frames: CSSKeyframesRule[];
}

// scoped.ts replaces a sheet when its source changes. Keep rule references
// only for that sheet's lifetime. Matches depend on the current drawing.
const saved = new WeakMap<CSSStyleSheet, Index>();

export function sheetIndex(sheet: CSSStyleSheet): Index {
  const prior = saved.get(sheet);
  if (prior) return prior;
  const index: Index = { visibility: [], media: [sheet.media], frames: [] };
  for (const rule of rulesOf(sheet.cssRules)) {
    if (rule instanceof CSSMediaRule) index.media.push(rule.media);
    if (rule instanceof CSSKeyframesRule) index.frames.push(rule);
    if (affectsVisibility(rule)) index.visibility.push(rule);
  }
  saved.set(sheet, index);
  return index;
}

function affectsVisibility(rule: CSSRule) {
  return (
    rule instanceof CSSImportRule ||
    rule instanceof CSSKeyframesRule ||
    (rule instanceof CSSStyleRule && rule.selectorText.includes(':has(')) ||
    ('style' in rule && mayUseContents((rule as CSSStyleRule).style))
  );
}
