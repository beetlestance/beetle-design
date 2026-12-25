/* What the design's styles say of an element, as written: a computed width does not tell whether
   anyone set it. The last rule that matches wins, as between rules of equal weight. */

export interface Declared {
  value: string;
  /** The selector of the rule that sets it; null for a `style` attribute. */
  selector: string | null;
}

function styleRules(rules: CSSRuleList): CSSStyleRule[] {
  return [...rules].flatMap((rule) => {
    if (rule instanceof CSSStyleRule) return [rule];
    if (rule instanceof CSSMediaRule && !window.matchMedia(rule.media.mediaText).matches) return [];
    return 'cssRules' in rule ? styleRules(rule.cssRules as CSSRuleList) : [];
  });
}

const matches = (el: Element, selector: string) => {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
};

/** The design's own rules, without the runtime's and the frame's. */
export function designRules(): CSSStyleRule[] {
  const sheet = (document.getElementById('bd-css') as HTMLStyleElement | null)?.sheet;
  return sheet ? styleRules(sheet.cssRules) : [];
}

export function declared(rules: CSSStyleRule[], el: Element, property: string): Declared | undefined {
  const inline = (el as HTMLElement).style?.getPropertyValue(property);
  if (inline) return { value: inline, selector: null };
  const found = rules.filter((r) => r.style.getPropertyValue(property) && matches(el, r.selectorText)).at(-1);
  return found && { value: found.style.getPropertyValue(property), selector: found.selectorText };
}
