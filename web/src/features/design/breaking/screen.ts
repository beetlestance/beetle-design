/* One screen's content: its Demo fixture, the fields it shows, the state that shows each and where
   on the page each is. */
import { contentFields, type ContentField } from '@beetle-design/contracts';
import { anchorKey, type Anchor } from '../../../../frame/protocol.js';
import { parseMarkup } from '../markup.js';
import type { Design, ScreenDef, StateDef } from '../model.js';
import { boundOn } from './bound.js';
import type { Content } from './fixture.js';

export interface ScreenContent extends Content {
  /** By field name. */
  states: ReadonlyMap<string, StateDef>;
  /** By field name: for each place that shows it, the elements around it, the nearest first. */
  at: ReadonlyMap<string, Anchor[][]>;
  /** By `anchorKey`: the classes of each element with an id that has one. Elements alike are one
      piece of the design, so what breaks on each of them is one fault. */
  alike: ReadonlyMap<string, string>;
  /** By `anchorKey`: the elements with an id inside a `nav`. */
  navigation: ReadonlySet<string>;
}

/** The content a screen is tried over: `ideal`, else its first profile. */
export const profileOf = (screen: ScreenDef) =>
  screen.profiles.includes('ideal') ? 'ideal' : (screen.profiles[0] ?? 'ideal');

/** `profile` is the one whose fixture is the Demo content. */
export function screenContent(design: Design, screen: ScreenDef, profile: string): ScreenContent {
  const fixture = design.fixtures[profile] ?? {};
  const all = new Map<string, ContentField>(contentFields(design.schema, fixture).map((f) => [f.name, f]));
  const states = new Map<string, StateDef>();
  const at = new Map<string, Anchor[][]>();
  for (const bound of boundOn(design, screen)) {
    const { key, full, list, state } = bound;
    const name = list !== null && all.has(`${list}.${key}`) ? `${list}.${key}` : full;
    if (!all.has(name)) continue;
    if (!states.has(name)) states.set(name, state);
    at.set(name, [...(at.get(name) ?? []), bound.at]);
  }
  return {
    fixture,
    states,
    at,
    ...marksOn(design, screen),
    fields: [...all.values()].filter((f) => states.has(f.name)),
  };
}

function marksOn(design: Design, screen: ScreenDef): Pick<ScreenContent, 'alike' | 'navigation'> {
  const alike = new Map<string, string>();
  const navigation = new Set<string>();
  const read = (file: string, html: string) => {
    const page = parseMarkup(html);
    for (const el of (page.querySelector('template')?.content ?? page.body).querySelectorAll('[data-id]')) {
      const key = anchorKey({ file, id: el.getAttribute('data-id') ?? '' });
      if (el.hasAttribute('class')) alike.set(key, `${el.localName}.${el.className}`);
      if (el.closest('nav')) navigation.add(key);
    }
  };
  read(`screens/${screen.id}.html`, design.html[screen.id] ?? '');
  for (const [name, html] of Object.entries(design.components)) read(`components/${name}.html`, html);
  return { alike, navigation };
}
