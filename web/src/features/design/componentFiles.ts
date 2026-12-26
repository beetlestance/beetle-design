/* The files read for what is not made of a design's components: its screens, the parts of its
   interface and its components; and where in them an element is. */
import { isPiece } from './componentUses.js';
import { parseComponent, parseMarkup } from './markup.js';
import type { Design } from './model.js';
import { listedComponents, pageOfComponent } from './stylesheet/pages.js';

export type FileRef = { screen: string } | { component: string };

export interface Read {
  file: FileRef;
  /** A component people see as one: what it writes inside itself is its own affair. */
  component: boolean;
  roots: Element[];
}

/** An element as written, to look at it. */
export interface Spot {
  file: FileRef;
  id: string;
  /** The states it shows in, null when in all of them. */
  states: string[] | null;
  /** "div.name". */
  label: string;
}

const labelOf = (el: Element): string =>
  el.localName === 'bd-use'
    ? `${el.getAttribute('name') ?? ''} use`
    : [el.localName, ...[...el.classList].slice(0, 2)].join('.');

/** A state of a screen that no component reads, to mark an element in. */
export const isMarker = (el: Element) => el.classList.contains('bd-state') || el.localName === 'bd-style';

/** The states that every `data-when` around an element allows. */
function statesOf(el: Element): string[] | null {
  let allowed: string[] | null = null;
  for (let at: Element | null = el; at; at = at.parentElement) {
    const when = at.getAttribute('data-when')?.trim();
    if (!when?.startsWith('state:')) continue;
    const named = when.slice('state:'.length).split(/\s+/);
    allowed = allowed === null ? named : allowed.filter((s) => named.includes(s));
  }
  return allowed;
}

export const spotOf = (el: Element, file: FileRef): Spot => ({
  file,
  id: el.getAttribute('data-id') ?? '',
  states: statesOf(el),
  label: labelOf(el),
});

export const templateOf = (design: Design, name: string): Element[] => [
  ...(parseComponent(design.components[name] ?? '').querySelector('template')?.content.children ?? []),
];

const CONTROL = 'button, a, input, select, textarea';

/** A piece that uses a component or holds a control is part of the interface, not a picture. */
function isInterface(design: Design, name: string, listed: ReadonlySet<string>): boolean {
  if (!isPiece(design, name) || pageOfComponent(design, name)) return false;
  return templateOf(design, name).some((root) => {
    if (root.matches(CONTROL) || root.querySelector(CONTROL)) return true;
    const uses = [...root.querySelectorAll('bd-use'), ...(root.localName === 'bd-use' ? [root] : [])];
    return uses.some((use) => listed.has(use.getAttribute('name') ?? ''));
  });
}

export function filesOf(design: Design): Read[] {
  const listed = new Set(listedComponents(design));
  const screens = design.screens.map(({ id }): Read => ({
    file: { screen: id },
    component: false,
    roots: [...parseMarkup(design.html[id] ?? '').children],
  }));
  const parts = Object.keys(design.components).flatMap((name): Read[] => {
    const component = listed.has(name);
    if (!component && !isInterface(design, name, listed)) return [];
    return [{ file: { component: name }, component, roots: templateOf(design, name) }];
  });
  return [...screens, ...parts];
}
