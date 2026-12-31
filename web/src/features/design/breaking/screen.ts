/* One screen's content: its Demo fixture, the fields it shows, the state each is tried in and where
   on the page each is. */
import type { ContentField } from '@beetle-design/contracts';
import { anchorFor } from '../../../../frame/address.js';
import { anchorKey, type Anchor } from '../../../../frame/protocol.js';
import { drawnScreen } from '../drawn.js';
import { fieldsOf } from '../fields.js';
import { contentAt } from '../folders.js';
import type { Design, ScreenDef, StateDef } from '../model.js';
import { boundOn, type Bound } from './bound.js';
import type { Content } from './fixture.js';
import { folderFields, onState, stateFor } from './folder.js';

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
  /** The content as one state has it, which what is tried there is put over. */
  in: (state: string) => ScreenContent;
}

/** The content a screen is tried over: `ideal`, else its first profile. */
export const profileOf = (screen: ScreenDef) =>
  screen.profiles.includes('ideal') ? 'ideal' : (screen.profiles[0] ?? 'ideal');

const NO_CONTENT: Content['fixture'] = {};

/** What the screen binds, and the fields its content has, by name. */
function fieldsBound(design: Design, screen: ScreenDef, profile: string) {
  const fixture = contentAt(design, screen.id, profile) ?? NO_CONTENT;
  const folder = design.folders?.pages[screen.id] ? { screen, profile } : undefined;
  const bound = boundOn(design, screen);
  const known = folder ? folderFields(design, folder, bound) : fieldsOf(design.schema, fixture);
  const all = new Map<string, ContentField>(known.map((f) => [f.name, f]));
  return { fixture, folder, all, ...placed(bound, all) };
}

/** As many as `screenContent` has fields, without drawing the screen to mark where each one is. */
export const fieldCount = (design: Design, screen: ScreenDef, profile: string): number =>
  fieldsBound(design, screen, profile).shownIn.size;

/** `profile` is the one whose fixture is the Demo content. */
export function screenContent(design: Design, screen: ScreenDef, profile: string): ScreenContent {
  const { fixture, folder, all, shownIn, at } = fieldsBound(design, screen, profile);
  const states = new Map(
    [...shownIn].map(([name, shown]) => {
      const field = all.get(name) as ContentField;
      return [name, folder ? stateFor(design, folder, field, shown) : (shown[0] as StateDef)];
    }),
  );
  return perState(design, screen, profile, {
    fixture,
    states,
    at,
    ...marksOn(design, screen),
    fields: [...all.values()].filter((f) => states.has(f.name)),
  });
}

/** Adds `in`. The worker reads the rest in its browser page and adds this itself: a function does not
    cross from the one to the other. */
export function perState(
  design: Design,
  screen: ScreenDef,
  profile: string,
  known: Omit<ScreenContent, 'in'>,
): ScreenContent {
  // A flat screen has one content for every state.
  const content: ScreenContent = { ...known, in: () => content };
  if (design.folders?.pages[screen.id]) content.in = onState(design, { screen, profile }, content);
  return content;
}

/** For each field bound: the states that show it, and the elements around each place that does. */
function placed(bound: readonly Bound[], fields: ReadonlyMap<string, ContentField>) {
  const shownIn = new Map<string, StateDef[]>();
  const at = new Map<string, Anchor[][]>();
  for (const { key, full, list, state, at: around } of bound) {
    const name = list !== null && fields.has(`${list}.${key}`) ? `${list}.${key}` : full;
    if (!fields.has(name)) continue;
    shownIn.set(name, [...(shownIn.get(name) ?? []), state]);
    at.set(name, [...(at.get(name) ?? []), around]);
  }
  return { shownIn, at };
}

function marksOn(design: Design, screen: ScreenDef): Pick<ScreenContent, 'alike' | 'navigation'> {
  const alike = new Map<string, string>();
  const navigation = new Set<string>();
  for (const el of drawnScreen(design, screen.id).querySelectorAll('[data-id]')) {
    const key = anchorKey(anchorFor(el, `screens/${screen.id}.html`));
    if (el.hasAttribute('class')) alike.set(key, `${el.localName}.${el.className}`);
    if (el.closest('nav')) navigation.add(key);
  }
  return { alike, navigation };
}
