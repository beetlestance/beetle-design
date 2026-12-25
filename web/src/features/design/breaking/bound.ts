/* The content keys a screen's markup and components bind, each with the list whose rows it is in,
   the state that shows it and the elements it is in: what a state opens is looked at with it open. */
import type { Anchor } from '../../../../frame/protocol.js';
import { parseMarkup } from '../markup.js';
import type { Design, ScreenDef, StateDef } from '../model.js';

export interface Bound {
  key: string;
  /** The `data-each` it sits in. */
  list: string | null;
  state: StateDef;
  /** The elements with an id around the binding, the nearest first. */
  at: Anchor[];
}

const parse = (html: string): ParentNode => {
  const page = parseMarkup(html);
  return page.querySelector('template')?.content ?? page.body;
};

const keysOf = (el: Element) =>
  [...el.attributes].filter((a) => /^data-(k|v|bind-.+)$/.test(a.name)).map((a) => a.value);

interface Place {
  list: string | null;
  state: StateDef;
  depth: number;
  file: string;
  at: Anchor[];
}

/** The states of a screen: the plain one, and which element each other one opens. */
function statesOf(screen: ScreenDef) {
  const plain = screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);
  return { plain, opening: new Map(screen.states.flatMap((s) => (s.open === null ? [] : [[s.open, s] as const]))) };
}

/** Every binding in the order it is met; a list bound twice is met twice. */
export function boundOn(design: Design, screen: ScreenDef): Bound[] {
  const { plain, opening } = statesOf(screen);
  const out: Bound[] = [];
  const used = (el: Element) => {
    const name = el.localName === 'bd-use' ? (el.getAttribute('name') ?? '') : '';
    const html = Object.hasOwn(design.components, name) ? design.components[name] : undefined;
    return html === undefined ? undefined : { root: parse(html), file: `components/${name}.html` };
  };
  const enter = (el: Element, { list, state, depth, file, at }: Place) => {
    const id = el.getAttribute('data-id');
    const here = {
      ...{ list, depth, file },
      state: opening.get(id ?? '') ?? state,
      at: id === null ? at : [{ file, id }, ...at],
    };
    const each = el.getAttribute('data-each');
    for (const key of keysOf(el)) out.push({ key, list, state: here.state, at: here.at });
    if (each !== null) out.push({ key: each, list: null, state: here.state, at: here.at });
    const inside = { ...here, list: each ?? list };
    const component = depth < 8 ? used(el) : undefined;
    if (component) walk(component.root, { ...inside, depth: depth + 1, file: component.file });
    walk(el, inside);
  };
  const walk = (parent: ParentNode, at: Place) => {
    for (const el of parent.children) enter(el, at);
  };
  const html = design.html[screen.id];
  if (html !== undefined)
    walk(parse(html), { list: null, state: plain, depth: 0, file: `screens/${screen.id}.html`, at: [] });
  return out;
}
