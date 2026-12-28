/* A name for everything a screen's results come from: its page and the components on it, its states,
   the content it shows and that content's schema, the tokens, the styles that can apply, the sizes,
   Beetle Design's own checks and RUN. The same name, the same results, in any version and any
   browser. */
import { readPath } from '@beetle-design/contracts';
import { hashOf } from '../../../frame/hash.js';
import { fieldsOf } from './fields.js';
import { contentsAt } from './folders.js';
import { RUN } from './frames.js';
import type { Design, ScreenDef } from './model.js';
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
  const contents = contentsAt(design, screen.id, profile).map((content) => content ?? NO_CONTENT);
  const keys = [...page.keys].sort();
  const shown = contents
    .flatMap((content) => fieldsOf(design.schema, content))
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
    keys.map((key) => [key, ...contents.map((content) => readPath(content, key) ?? null)]),
    shown,
    design.tokens,
    page.styles,
    ...(design.folders?.pages[screen.id]
      ? [Object.values(design.folders.pages[screen.id] ?? {}).map((p) => [design.folders?.markup[p.html], p.content])]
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
