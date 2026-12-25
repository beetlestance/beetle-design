/* A name for everything a screen's results come from: its page and the components on it, its states,
   the content it shows and that content's schema, the tokens, the styles that can apply, the sizes,
   Beetle Design's own checks and the browser. The same name, the same results, in any version. */
import { contentFields, readPath } from '@beetle-design/contracts';
import { thisBrowser } from '../../app/browser.js';
import { FRAMES } from './frames.js';
import { parseMarkup } from './markup.js';
import type { Design, ScreenDef } from './model.js';
import { stylesFor, type Names } from './styles.js';

/** Raised when what a run makes of a page changes. The check page's own changes are in its name. */
const RUN = 1;

const KEYS = /^data-(k|v|each|when|bind-.+)$/;

interface Page extends Names {
  classes: Set<string>;
  ids: Set<string>;
  keys: Set<string>;
  /** The screen and its components, as written. */
  markup: string[];
}

/** The names and content keys one element asks for. */
function note(page: Page, el: Element) {
  for (const name of el.classList) page.classes.add(name);
  if (el.id) page.ids.add(el.id);
  for (const a of el.attributes) if (KEYS.test(a.name)) page.keys.add(a.value.replace(/^empty:/, ''));
}

function read(page: Page, design: Design, html: string, seen: Set<string>) {
  const parsed = parseMarkup(html);
  const root = parsed.querySelector('template')?.content ?? parsed.body;
  page.markup.push(html);
  for (const el of root.querySelectorAll('*')) {
    note(page, el);
    const component = el.localName === 'bd-use' ? (el.getAttribute('name') ?? '') : '';
    if (seen.has(component) || !Object.hasOwn(design.components, component)) continue;
    seen.add(component);
    read(page, design, design.components[component] ?? '', seen);
  }
}

function pageOf(design: Design, screen: ScreenDef): Page {
  const page: Page = { classes: new Set(), ids: new Set(), keys: new Set(), markup: [] };
  read(page, design, design.html[screen.id] ?? '', new Set());
  return page;
}

/** A 53-bit hash (cyrb53), twice, as 26 hexadecimal digits. */
function hashOf(text: string): string {
  const once = (seed: number) => {
    let [a, b] = [0xdeadbeef ^ seed, 0x41c6ce57 ^ seed];
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      a = Math.imul(a ^ code, 2654435761);
      b = Math.imul(b ^ code, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, '0');
  };
  return once(1) + once(2);
}

function partsOf(design: Design, screen: ScreenDef, profile: string): unknown[] {
  const page = pageOf(design, screen);
  const fixture = design.fixtures[profile] ?? {};
  const keys = [...page.keys].sort();
  const shown = contentFields(design.schema, fixture)
    .filter((f) => page.keys.has(f.key) || page.keys.has(f.name))
    .map(({ name, schema, kind, optional, copy, countOf, demo }) => ({
      ...{ name, schema, kind, optional },
      ...{ copy, countOf, demo },
    }));
  return [
    [RUN, FRAMES.check, thisBrowser],
    [design.file.viewports.map((v) => [v.width, v.height]), design.file.rtl === true, design.file.skins],
    [screen.id, screen.states, profile],
    page.markup,
    keys.map((key) => [key, readPath(fixture, key) ?? null]),
    shown,
    design.tokens,
    stylesFor(design.css, page),
  ];
}

const known = new WeakMap<Design, Map<string, string>>();

export function stampOf(design: Design, screen: ScreenDef, profile: string): string {
  const mine = known.get(design) ?? new Map<string, string>();
  known.set(design, mine);
  const key = `${screen.id}|${profile}`;
  const found = mine.get(key) ?? `${screen.id}|${hashOf(JSON.stringify(partsOf(design, screen, profile)))}`;
  mine.set(key, found);
  return found;
}
