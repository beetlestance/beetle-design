/* Markup of a screen that copies a component by hand. Said only where it is certain: the same
   elements with the same classes in the same order as the component's template, a template that is
   more than one plain box, and no second component it could be. */
import { usedBy } from '@beetle-design/contracts/attributes';
import { templateRoot } from './componentUses.js';
import { listedComponents } from './stylesheet/pages.js';
import { parseMarkup } from './markup.js';
import type { Design } from './model.js';

export interface Copy {
  component: string;
  screen: string;
  /** The first copy's `data-id`, and each copy's. */
  id: string;
  ids: string[];
}

/** What one element alone says enough of: a control with a class of its own. */
const CONTROLS = ['button', 'a', 'input', 'select', 'textarea'];
const SHAPING = ['type', 'role', 'd', 'viewBox'];
/** A template smaller than this is a copy only when it is a control. */
const ENOUGH = 3;

const classes = (el: Element) => [...el.classList].sort().join(' ');
const keyOf = (el: Element) => `${el.localName} ${classes(el)}`;

const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Words the template writes itself have to be there; those it reads from content may be any. */
function sameWords(el: Element, template: Element): boolean {
  if (template.hasAttribute('data-text') || template.children.length > 0) return true;
  return !el.hasAttribute('data-text') && words(el) === words(template);
}

function matches(el: Element, template: Element): boolean {
  if (usedBy(template.localName) !== undefined) return el.localName === template.localName;
  return (
    keyOf(el) === keyOf(template) &&
    SHAPING.every((a) => el.getAttribute(a) === template.getAttribute(a)) &&
    el.hasAttribute('data-each') === template.hasAttribute('data-each') &&
    el.children.length === template.children.length &&
    sameWords(el, template) &&
    [...template.children].every((child, i) => matches(el.children[i] as Element, child))
  );
}

/** Templates that can be told, by their outermost element. One with a slot holds anything, so it
    cannot, nor can one that draws by kind. */
function templates(design: Design): Map<string, [string, Element][]> {
  const out = new Map<string, [string, Element][]>();
  for (const name of listedComponents(design)) {
    const root = templateRoot(design, name);
    if (!root || root.classList.length === 0 || root.querySelector('slot, [data-kind]')) continue;
    if (root.querySelectorAll('*').length + 1 < ENOUGH && !CONTROLS.includes(root.localName)) continue;
    const list = out.get(keyOf(root));
    if (list) list.push([name, root]);
    else out.set(keyOf(root), [[name, root]]);
  }
  return out;
}

export function copiesIn(design: Design): Copy[] {
  const known = templates(design);
  const found = new Map<string, Copy>();
  const visit = (el: Element, screen: string): void => {
    const is = (known.get(keyOf(el)) ?? []).filter(([, root]) => matches(el, root));
    const [component] = is[0] ?? [];
    const id = el.getAttribute('data-id');
    if (is.length === 1 && component !== undefined && id) {
      const key = `${screen}/${component}`;
      const copy = found.get(key);
      if (copy) copy.ids.push(id);
      else found.set(key, { component, screen, id, ids: [id] });
      return;
    }
    for (const child of el.children) visit(child, screen);
  };
  if (known.size > 0)
    for (const { id } of design.screens) for (const el of parseMarkup(design.html[id] ?? '').children) visit(el, id);
  return [...found.values()];
}
