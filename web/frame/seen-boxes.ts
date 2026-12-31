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
  'img',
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
const uncertain = (value = '') => /^(contents|inherit)$/i.test(value) || value.includes('(') || value.includes('\\');

export const mayUseContents = (style: CSSStyleDeclaration) => uncertain(style.display) || uncertain(style.all);

function scoped(rule: CSSRule) {
  for (let ancestor = rule.parentRule; ancestor; ancestor = ancestor.parentRule)
    if (ancestor.constructor.name === 'CSSScopeRule') return true;
  return false;
}

// Only rules that set content can generate before/after boxes, but for a
// quotation's, which the browser's own style makes: asking for the style of one
// that is not there costs as much as for one that is. Restrict the shortcut to
// plain terminal pseudos and let the browser match the entire originating
// selector. Fall back for anything context dependent.
class Generated {
  private readonly owners = new Set<string>();
  private possible?: Set<Element>;
  private remaining = 64 * 1024;
  private all = false;

  rule(rule: CSSRule, nested: boolean, split: (list: string) => string[]) {
    if (rule instanceof CSSImportRule) {
      this.all = true;
      return;
    }
    if (!('style' in rule)) return;
    const style = (rule as CSSStyleRule).style;
    if (!style.content && !style.all) return;
    if (nested || !(rule instanceof CSSStyleRule) || scoped(rule) || /:scope|[&\\]/i.test(rule.selectorText)) {
      this.all = true;
      return;
    }
    for (const part of split(rule.selectorText)) this.collect(part);
  }

  private collect(part: string) {
    if (!/::?(before|after)\b/i.test(part)) return;
    const owner = part.replace(/::?(before|after)$/i, '');
    if (!owner || owner === part || /[\s>+~]$/.test(owner)) {
      this.all = true;
      return;
    }
    this.remaining -= owner.length + 2;
    if (this.remaining < 0) this.all = true;
    else this.owners.add(owner);
  }

  needed(el: Element) {
    if (this.all || el.localName === 'q') return true;
    if (!this.owners.size) return false;
    try {
      this.possible ??= new Set(document.querySelectorAll([...this.owners].join(', ')));
      return this.possible.has(el);
    } catch {
      this.all = true;
      return true;
    }
  }
}

export class Boxes {
  readonly generated = new Generated();
  private readonly possible = new Set<Element>();
  private all = false;

  rule(rule: CSSRule, nested: boolean) {
    if (this.all || !('style' in rule)) return;
    const style = (rule as CSSStyleRule).style;
    if (!mayUseContents(style)) return;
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
    if (!el.checkVisibility || el.checkVisibility() || mayUseContents(el.style)) return false;
    return hasBoxParent(el.parentElement);
  }
}

// bindStates sets both properties. A hidden attribute alone is overridable.
export const inactive = (el: HTMLElement) =>
  el.hidden && el.style.display === 'none' && el.style.getPropertyPriority('display') === 'important';

// A display:contents wrapper has no box. Follow ordinary wrappers to
// the layout parent, stopping if an ancestor could suppress its contents.
function hasBoxParent(parent: HTMLElement | null) {
  while (parent && PARENT.has(parent.localName)) {
    const style = getComputedStyle(parent);
    if (style.contentVisibility !== 'visible') return false;
    if (parent.checkVisibility()) return true;
    if (style.display !== 'contents') return false;
    parent = parent.parentElement;
  }
  return false;
}
