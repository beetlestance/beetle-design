/* Controls a screen or a part of the interface writes by hand, in its own markup or into a
   component's slot, and the component the design has for each, if it has one. */
import { isMarker, spotOf, templateOf, type Read, type Spot } from './componentFiles.js';
import { isBoxed, type Rules } from './componentLooks.js';
import type { Design } from './model.js';
import { listedComponents } from './stylesheet/pages.js';

interface Control {
  /** "button", and "buttons". */
  one: string;
  many: string;
  is: string;
}

/** The first that an element is, so the narrower ones stand first. */
const CONTROLS: Control[] = [
  { one: 'tab', many: 'tabs', is: '[role="tab"]' },
  { one: 'menu item', many: 'menu items', is: '[role^="menuitem"]' },
  { one: 'checkbox', many: 'checkboxes', is: 'input[type="checkbox"], [role="checkbox"], [role="switch"]' },
  { one: 'radio button', many: 'radio buttons', is: 'input[type="radio"], [role="radio"]' },
  { one: 'button', many: 'buttons', is: 'button, [role="button"], input[type="button"], input[type="submit"], a' },
  { one: 'field', many: 'fields', is: 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])' },
  { one: 'list to pick from', many: 'lists to pick from', is: 'select' },
  { one: 'text box', many: 'text boxes', is: 'textarea' },
];

export interface HandControl {
  one: string;
  many: string;
  component: string | undefined;
  spot: Spot;
}

/** A field's component has to take the same kind of input, such as a search or an email. */
function sameAs(el: Element, { one, is }: Control): string {
  if (one !== 'field') return is;
  const type = el.getAttribute('type');
  return type === null || type === 'text'
    ? 'input:not([type]), input[type="text"]'
    : `input[type="${CSS.escape(type)}"]`;
}

/** Elements a component has at most for one control inside it to be what it is about. */
const SMALL = 8;

const holds = (root: Element, is: string) =>
  root.matches(is) ||
  (root.querySelectorAll(':not(bd-slot)').length < SMALL &&
    root.querySelectorAll('input, select, textarea').length === 1 &&
    root.querySelector(is) !== null);

/** The component that is that control: one named so, else the shortest name of those that are it,
    such as a row with one checkbox. A link's button is a `<button>` component. */
function componentFor(design: Design, { one }: Control, is: string): string | undefined {
  const own = one === 'button' ? 'button' : is;
  const found = listedComponents(design).filter((name) => templateOf(design, name).some((root) => holds(root, own)));
  const named = one.replaceAll(' ', '-');
  return found.includes(named) ? named : found.sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
}

/** A link is a control here only where it is drawn as a button. */
function controlOf(el: Element, rules: Rules): Control | undefined {
  const found = CONTROLS.find((c) => el.matches(c.is));
  const plain = el.localName === 'a' && !el.matches('[role]') && !isBoxed(el, rules);
  return plain ? undefined : found;
}

/** `said` holds what another warning says already, and `reported` gets each control named here. */
export function controlsIn(
  design: Design,
  read: Read,
  rules: Rules,
  { said, reported }: { said: WeakSet<Element>; reported: WeakSet<Element> },
): HandControl[] {
  const found: HandControl[] = [];
  const components = new Map<string, string | undefined>();
  const visit = (el: Element): void => {
    if (isMarker(el) || said.has(el)) return;
    const control = controlOf(el, rules);
    if (control) {
      const is = sameAs(el, control);
      if (!components.has(is)) components.set(is, componentFor(design, control, is));
      const { one, many } = control;
      reported.add(el);
      found.push({ one, many, component: components.get(is), spot: spotOf(el, read.file) });
    }
    for (const child of el.children) visit(child);
  };
  for (const el of read.roots) visit(el);
  return found;
}
