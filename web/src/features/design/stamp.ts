/* Names for what results come from. A state's own is for what is found on its drawing alone, so that a
   change it cannot read leaves its results. A screen's is for everything Break UI's come from: its page and the components on it, its states,
   the content it shows and that content's schema, the tokens, the styles that can apply, the sizes,
   Beetle Design's own checks and RUN. The same name, the same results, in any version and any
   browser. */
import { readPath, schemaAt } from '@beetle-design/contracts';
import { hashOf } from '../../../frame/hash.js';
import { heldHash } from './drawnFrom.js';
import { fieldsOf } from './fields.js';
import { contentsOf } from './folders.js';
import { RUN } from './frames.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from './model.js';
import { readPage } from './page.js';
import { rulesFor } from './styles.js';

const NO_CONTENT = {};

// Profile data varies but the screen dependency walk and CSS selection do not.
const indexed = new WeakMap<Design, { screen: string; page: ReturnType<typeof indexScreen> }>();
function indexScreen(design: Design, screen: ScreenDef) {
  const html = design.html[screen.id] ?? '';
  const page = readPage(design.components, html, true);
  return { keys: page.keys, markup: page.markup, styles: rulesFor(design.css, page) };
}
function partsOf(design: Design, screen: ScreenDef, profile: string): unknown[] {
  const previous = indexed.get(design);
  const page = previous?.screen === screen.id ? previous.page : indexScreen(design, screen);
  if (screen.profiles.length > 1 && page.styles.length < 256 * 1024) indexed.set(design, { screen: screen.id, page });
  else indexed.delete(design);
  const { all, shared, own } = contentsOf(design, screen.id, profile);
  const keys = [...page.keys].sort();
  const shown = fieldsOf(design.schema, all ?? NO_CONTENT)
    .filter((f) => page.keys.has(f.key) || page.keys.has(f.name))
    .map(({ name, schema, kind, optional, copy, countOf, demo }) => ({
      ...{ name, schema, kind, optional },
      ...{ copy, countOf, demo },
    }));
  return [
    [RUN],
    [design.file.viewports.map((v) => [v.width, v.height]), design.file.rtl === true, design.file.skins],
    [screen.id, screen.states, profile],
    page.markup,
    keys.map((key) => [key, ...shared.map((content) => readPath(content ?? NO_CONTENT, key) ?? null)]),
    shown,
    design.tokens,
    page.styles,
    ...(design.folders?.pages[screen.id]
      ? [
          Object.values(design.folders.pages[screen.id] ?? {}).map((p) => [design.folders?.markup[p.html], p.content]),
          own,
          // Every bound key is tried, so what the schema says at one counts, described or not before.
          ['folder fields', keys.map((key) => schemaAt(design.schema, key) ?? null)],
        ]
      : []),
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

/** One state of a screen with one content profile. */
export interface Stamped {
  screen: ScreenDef;
  state: StateDef;
  profile: string;
}

const states = new WeakMap<Design, Map<string, string>>();
const sheets = new WeakMap<Design, string>();

/** What every drawing of a design may be judged by: its themes, its sizes, and all its tokens, as a
    check may offer one the page does not use. */
function sheetOf(design: Design): string {
  const { viewports, rtl, skins } = design.file;
  const parts = [RUN, viewports.map((v) => [v.id, v.width, v.height]), rtl === true, skins, design.tokens];
  const found = sheets.get(design) ?? hashOf(JSON.stringify(parts));
  sheets.set(design, found);
  return found;
}

/** Made from the files alone, without a page to read them: the installation's renderer and every
    browser have the same. */
export function stateStamp(design: Design, { screen, state, profile }: Stamped): string {
  const mine = states.get(design) ?? new Map<string, string>();
  states.set(design, mine);
  const key = [screen.id, state.id, profile].join('|');
  const known = mine.get(key);
  if (known !== undefined) return known;
  const drawing = drawingOf(design, { screen, state, profile, skin: '' });
  const page = drawing.ok
    ? [heldHash(drawing.payload), drawing.payload.open, drawing.payload.state ?? null]
    : [drawing.reason];
  const stamp = `${screen.id}|${hashOf(JSON.stringify([sheetOf(design), profile, page]))}`;
  mine.set(key, stamp);
  return stamp;
}
