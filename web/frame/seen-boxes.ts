/** Reading computed style on a display:none subtree can force style resolution even
    though layout has already skipped it. A missing box alone is ambiguous: display:
    contents has no box but can expose children, roles and generated content. */
const BOX = new Set([
  'div',
  'span',
  'p',
  'section',
  'article',
  'aside',
  'nav',
  'ol',
  'ul',
  'li',
  'button',
  'a',
  'figure',
  'header',
  'footer',
  'main',
  'label',
]);
const PARENT = new Set([...BOX, 'body', 'form', 'dialog']);

// CSSOM normalizes ordinary display keywords. Variables and functions can
// also resolve to contents, so leave matching elements to the full walk.
const uncertain = (value = '') => value.toLowerCase() === 'contents' || value.includes('(') || value.includes('\\');

function scoped(rule: CSSRule) {
  for (let ancestor = rule.parentRule; ancestor; ancestor = ancestor.parentRule)
    if (ancestor.constructor.name === 'CSSScopeRule') return true;
  return false;
}

export class Boxes {
  private readonly possible = new Set<Element>();
  private all = false;

  rule(rule: CSSRule, nested: boolean) {
    if (this.all || !('style' in rule)) return;
    const style = (rule as CSSStyleRule).style;
    if (!uncertain(style.display)) return;
    if (nested || !(rule instanceof CSSStyleRule) || rule.selectorText.includes(':scope') || scoped(rule)) {
      this.all = true;
      return;
    }
    try {
      for (const el of document.querySelectorAll(rule.selectorText)) this.possible.add(el);
    } catch {
      this.all = true;
    }
  }

  hidden(el: Element) {
    if (!(el instanceof HTMLElement)) return false;
    if (inactive(el)) return true;
    if (this.all || !BOX.has(el.localName) || this.possible.has(el)) return false;
    if (!el.checkVisibility || el.checkVisibility() || uncertain(el.style.display)) return false;
    return hasBoxParent(el.parentElement);
  }
}

// bindStates sets both properties. A hidden attribute alone is overridable.
const inactive = (el: HTMLElement) =>
  el.hidden && el.style.display === 'none' && el.style.getPropertyPriority('display') === 'important';

// Only infer display:none directly under an ordinary, laid out parent.
// An ancestor can suppress its contents without changing display.
function hasBoxParent(parent: HTMLElement | null) {
  return (
    parent !== null &&
    PARENT.has(parent.localName) &&
    parent.checkVisibility() &&
    getComputedStyle(parent).contentVisibility === 'visible'
  );
}
