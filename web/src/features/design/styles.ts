/* The parts of a design's styles that can apply to a page: a rule naming a class or an id that the
   page does not have cannot. Whatever is not plainly that is kept, so that a change to it is
   noticed. */

/** Every class and id a page's markup has. */
export interface Names {
  classes: ReadonlySet<string>;
  ids: ReadonlySet<string>;
}

/** One selector of a list; what is in brackets or parentheses asks for nothing by itself. */
function canMatch(selector: string, { classes, ids }: Names): boolean {
  let bare = selector.replace(/\[[^\]]*\]/g, '');
  for (let before = ''; before !== bare;) [before, bare] = [bare, bare.replace(/\([^()]*\)/g, '')];
  // An escaped name is not read here.
  if (bare.includes('\\')) return true;
  return [...bare.matchAll(/([.#])(-?[_a-zA-Z\u00a0-\uffff][-\w\u00a0-\uffff]*)/g)].every(([, sign, name = '']) =>
    (sign === '.' ? classes : ids).has(name),
  );
}

/** Commas inside parentheses or brackets do not end a selector. */
const listOf = (selectors: string) => selectors.split(/,(?![^()[\]]*[)\]])/);

function applying(rules: CSSRuleList, names: Names): string[] {
  return [...rules].flatMap((rule) => {
    if (rule instanceof CSSStyleRule) {
      const nested = 'cssRules' in rule && (rule.cssRules as CSSRuleList).length > 0;
      return nested || listOf(rule.selectorText).some((s) => canMatch(s, names)) ? [rule.cssText] : [];
    }
    if (rule instanceof CSSGroupingRule) {
      const inner = applying(rule.cssRules, names);
      return inner.length > 0 ? [rule.cssText.slice(0, rule.cssText.indexOf('{')), ...inner, '}'] : [];
    }
    return [rule.cssText];
  });
}

const parsed = new Map<string, CSSStyleSheet>();

export function stylesFor(css: string, names: Names): string {
  let sheet = parsed.get(css);
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    parsed.clear();
    parsed.set(css, sheet);
  }
  return applying(sheet.cssRules, names).join('\n');
}
