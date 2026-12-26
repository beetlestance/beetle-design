/* A name for everything a screen's results come from: its page and the components on it, its states,
   the content it shows and that content's schema, the tokens, the styles that can apply, the sizes,
   Beetle Design's own checks and RUN. The same name, the same results, in any version and any
   browser. */
import { readPath } from '@beetle-design/contracts';
import { hashOf } from '../../../frame/hash.js';
import { fieldsOf } from './fields.js';
import { FRAMES } from './frames.js';
import { parseMarkup } from './markup.js';
import type { Design, ScreenDef } from './model.js';
import { readPage, templateOf } from './page.js';
import { stylesFor } from './styles.js';

/** Raised by hand when what a run makes of a page changes outside the check page, whose own changes
    are in the name (docs/system/web.md#kept-results): kept results are found again. A browser's
    update does not raise it. */
const RUN = 7;

const NO_CONTENT = {};

function partsOf(design: Design, screen: ScreenDef, profile: string): unknown[] {
  const html = design.html[screen.id] ?? '';
  const page = readPage(design.components, templateOf(parseMarkup(html)), html);
  const fixture = design.fixtures[profile] ?? NO_CONTENT;
  const keys = [...page.keys].sort();
  const shown = fieldsOf(design.schema, fixture)
    .filter((f) => page.keys.has(f.key) || page.keys.has(f.name))
    .map(({ name, schema, kind, optional, copy, countOf, demo }) => ({
      ...{ name, schema, kind, optional },
      ...{ copy, countOf, demo },
    }));
  return [
    [RUN, FRAMES.check],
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
