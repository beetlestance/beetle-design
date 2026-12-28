/* Only comparisons and Checks use this plan. Bind and validate the full inert
   template first. Keep the parts that other branches can observe, then attach
   the smaller drawing to Chromium's live document. */
import { openTarget } from './address.js';
import { inside } from './checks/hasSelectors.js';
import { rulesOf, sheets } from './checks/sheetIndex.js';
import type { LoadPayload } from './protocol.js';
import { inactive } from './seen-boxes.js';
import { splitSelectors } from './seen-interactions.js';

// Independent of viewport and theme. A dictionary belongs to one immutable
// version in the worker. A changed stylesheet needs its own plan.
const plans = new WeakMap<LoadPayload['components'], { css: string; selector: string | null }>();

// Protect the endpoint of every possible relative match. Its ancestors and
// siblings stay in place too. For an interaction, include even elements that
// do not have focus, hover or a checked state yet.
function endpoint(relative: string) {
  const selector = relative
    .trim()
    .replace(/^[>+~]\s*/, '')
    .replace(/:(hover|focus-within|focus|checked|empty)$/, '');
  const plain = selector.replace(/"[^"]*"|'[^']*'/g, '""').replace(/,\s*/g, ',');
  if (!plain || /:(?!(is|not)\()|[&\\]/i.test(plain)) return null;
  // A class cannot name html or body here: both are created by the
  // renderer. Match simple relationships in the bound tree itself.
  if (/^\.[\w-]+(?::not\(\[hidden\]\))? (?:> )?\.?[\w-]+$/.test(selector)) return selector;
  // Only simple chains outside functions. A final class or tag suffices.
  if (/[\s>+~]/.test(plain)) return /(?:\s|[>+~])(\.?[\w-]+)$/.exec(selector)?.[1] ?? null;
  // The opening target is protected separately before it gets data-open.
  if (selector.endsWith('[data-open]')) return '[data-open]';
  return selector;
}

function collect(rule: CSSRule, selectors: Set<string>) {
  if (rule instanceof CSSImportRule || rule.constructor.name === 'CSSScopeRule') return false;
  if (!(rule instanceof CSSStyleRule)) return true;
  const text = rule.selectorText;
  if (text.includes('\\') && /:has\(/i.test(text)) return false;
  for (const { index } of text.matchAll(/:has\(/gi)) {
    const parts = splitSelectors(inside(text, index + 5));
    if (!parts.length) return false;
    for (const part of parts) {
      const selector = endpoint(part);
      if (!selector) return false;
      selectors.add(selector);
    }
  }
  return true;
}

function compile() {
  const selectors = new Set<string>();
  for (const sheet of sheets()) for (const rule of rulesOf(sheet.cssRules)) if (!collect(rule, selectors)) return null;
  const selector = [...selectors].join(',');
  return selector.length <= 65536 ? selector : null;
}

function dependencies({ components, css }: LoadPayload) {
  const saved = plans.get(components);
  if (saved?.css === css) return saved.selector;
  const selector = compile();
  plans.set(components, { css, selector });
  return selector;
}

// ID targets (including ARIA names and SVG references), controls, resources,
// labels, and content with its own direction can affect other elements.
const WHOLE =
  '[id],datalist,fieldset,option,legend,details,summary,img,audio,video,source,picture,form,label,input,select,textarea,button[name],map,area,object,embed,canvas,template,slot,[dir=auto],[data-bd-cell],[data-bd-held]';

class Branches {
  readonly whole = new Set<Element>();
  readonly paths = new Set<Element>();

  keep(el: Element, whole: boolean) {
    if (whole) this.whole.add(el);
    for (let a = el.parentElement; a && !this.paths.has(a); a = a.parentElement) this.paths.add(a);
  }

  // Never remove individual siblings. Preserve descendant text and :empty.
  trim(root: Element) {
    const pending = [root];
    let changed = false;
    for (const el of pending) {
      if (!el.firstElementChild || this.whole.has(el)) continue;
      if (this.paths.has(el)) for (const child of el.children) pending.push(child);
      else {
        el.replaceChildren(el.textContent || ' ');
        changed = true;
      }
    }
    return changed;
  }
}

function needed(root: HTMLElement, p: LoadPayload) {
  const selector = dependencies(p);
  if (selector === null) return;
  const branches = new Branches();
  if (p.open !== null) {
    const target = openTarget(root, p.screenPath, p.open);
    if (!target) return;
    branches.keep(target, true);
  }
  for (const el of root.querySelectorAll(WHOLE)) branches.keep(el, true);
  if (selector) for (const el of root.querySelectorAll(selector)) branches.keep(el, false);
  return branches;
}

function removable(el: Element, root: HTMLElement, branches: Branches) {
  if (!(el instanceof HTMLElement) || !inactive(el) || !root.contains(el)) return false;
  for (let a = el.parentElement; a; a = a.parentElement) if (branches.whole.has(a)) return false;
  return true;
}

function reducePage(root: HTMLElement, p: LoadPayload) {
  if (
    p.conditions?.length ||
    root.querySelector('style,link,animate,animateTransform,animateMotion,set,[data-bd-cell],[data-bd-held]')
  )
    return false;
  const candidates = root.querySelectorAll<HTMLElement>('[hidden][data-when^="state:"]');
  if (!candidates.length) return false;
  let branches;
  try {
    branches = needed(root, p);
  } catch {
    return false;
  }
  if (!branches) return false;
  let changed = false;
  for (const el of candidates) {
    if (!removable(el, root, branches)) continue;
    if (branches.trim(el)) changed = true;
  }
  return changed;
}

/** How many elements the page on view was made without, and how deep the whole of it nests: what a
    browser would build, for checks/built.ts. */
export const spared = { elements: 0, depth: 0 };

function depthOf(root: Element): number {
  let deepest = 0;
  const walk = (el: Element, depth: number) => {
    deepest = Math.max(deepest, depth);
    for (const child of el.children) walk(child, depth + 1);
  };
  walk(root, 0);
  return deepest;
}

export function compact(root: HTMLElement, p: LoadPayload, lap: (name: string) => void) {
  Object.assign(spared, { elements: 0, depth: 0 });
  if (!p.compact || !p.still) return false;
  const before = root.getElementsByTagName('*').length;
  const depth = depthOf(root);
  const changed = reducePage(root, p);
  if (changed) Object.assign(spared, { elements: before - root.getElementsByTagName('*').length, depth });
  lap(changed ? 'compact' : 'whole');
  return changed;
}
