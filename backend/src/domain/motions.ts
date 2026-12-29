/* Named motions: `@keyframes` in styles/motion.css, used by name in styles/ and in a component's own
   `<style>`. Keyframes written elsewhere are still names a design may use. Pure. */
import { rulesOf } from './css-rules.js';
import { elementsOf } from './design-html.js';
import type { Files } from './handoff-parts.js';

export const MOTIONS_FILE = 'styles/motion.css';

/** One stylesheet of a design: a file of styles/, or a `<style>`. */
interface Sheet {
  path: string;
  css: string;
  /** The file's line the css starts on. */
  line: number;
  /** A component's own `<style>`. */
  own: boolean;
  /** Where a motion is used by name: styles/ and components' own styles. */
  uses: boolean;
}

function sheetsIn(path: string, text: string, parse = elementsOf): Sheet[] {
  if (path.startsWith('styles/')) return [{ path, css: text, line: 1, own: false, uses: true }];
  if (!path.endsWith('.html')) return [];
  return parse(text)
    .filter((el) => el.tag === 'style')
    .map((el) => {
      const own = !el.parent && path.startsWith('components/');
      return { path, css: text.slice(el.openEnd, el.closeStart), line: el.line, own, uses: own };
    });
}

const sheetsOf = (files: Files, parse = elementsOf) =>
  [...files.keys()].sort().flatMap((path) => sheetsIn(path, files.get(path) ?? '', parse));

const keyframes = /^@(?:-\w+-)?keyframes\s+["']?([^"']+?)["']?$/i;

const namesDefined = (css: string) => rulesOf(css).flatMap((rule) => keyframes.exec(rule.selector)?.[1] ?? []);

/** The motions one stylesheet defines, by name. */
export const motionsIn = (css: string): string[] => namesDefined(css);

interface Declaration {
  property: string;
  value: string;
  line: number;
}

interface Block {
  selector: string;
  declarations: Declaration[];
}

/** Comments and strings as spaces, so that nothing moves and nothing in them is read. */
const blanked = (css: string) =>
  css.replace(/\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (all) => all.replace(/[^\n]/g, ' '));

const written = (css: string) =>
  css
    .replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const lineAt = (text: string, at: number) => text.slice(0, at).split('\n').length;

/** `name: value` as written from `at`, when the piece is one. */
function declarationIn(text: string, at: number, end: number): Declaration | undefined {
  const piece = text.slice(at, end);
  const found = /^\s*([\w-]+)\s*:([\s\S]*)$/.exec(piece);
  if (!found) return undefined;
  const line = lineAt(text, at + piece.length - piece.trimStart().length);
  return { property: (found[1] as string).toLowerCase(), value: found[2] as string, line };
}

/** Each rule's own declarations. */
function blocksOf(css: string): Block[] {
  const text = blanked(css);
  const open: Block[] = [];
  const out: Block[] = [];
  let from = 0;
  for (const { 0: mark, index } of text.matchAll(/[{};]/g)) {
    if (mark === '{') open.push({ selector: written(css.slice(from, index)), declarations: [] });
    else {
      const declaration = declarationIn(text, from, index);
      if (declaration) open.at(-1)?.declarations.push(declaration);
      const closed = mark === '}' ? open.pop() : undefined;
      if (closed) out.push(closed);
    }
    from = index + 1;
  }
  return out;
}

const KEYWORDS = new Set(
  `ease ease-in ease-out ease-in-out linear step-start step-end infinite normal reverse alternate
   alternate-reverse none forwards backwards both running paused initial inherit unset revert revert-layer auto`.split(
    /\s+/,
  ),
);

/** The motion names in an `animation` or `animation-name` value. */
function namesIn(value: string): string[] {
  let rest = value.replace(/!\s*important/i, ' ');
  for (let before = ''; before !== rest;) {
    before = rest;
    rest = rest.replace(/[\w-]+\([^()]*\)/g, ' ');
  }
  return rest.split(/[,\s]+/).filter((v) => /^(-?[A-Za-z_]|--)[\w-]*$/.test(v) && !KEYWORDS.has(v.toLowerCase()));
}

interface Use {
  path: string;
  line: number;
  name: string;
  selector: string;
  own: boolean;
  block: Block;
}

const naming = /^(-webkit-)?animation(-name)?$/;

const usesIn = ({ path, css, line, own }: Sheet): Use[] =>
  blocksOf(css).flatMap((block) =>
    block.declarations
      .filter((d) => naming.test(d.property))
      .flatMap((d) =>
        namesIn(d.value).map((name) => ({
          path,
          line: line + d.line - 1,
          name,
          selector: block.selector,
          own,
          block,
        })),
      ),
  );

/** The motions styles/motion.css names. */
export const motionNames = (files: Files): string[] => [...new Set(namesDefined(files.get(MOTIONS_FILE) ?? ''))];

const allUses = (sheets: readonly Sheet[]) => sheets.filter((s) => s.uses).flatMap(usesIn);

/** A name nothing defines. A design without styles/motion.css is judged only in its components' own
    styles, so that one made before them is as it was. It pauses between sheets. */
export function* motionProblems(
  files: Files,
  say: (path: string, line: number, message: string) => void,
  parse = elementsOf,
): Generator<void, void> {
  const sheets = sheetsOf(files, parse);
  const known = new Set<string>();
  for (const sheet of sheets) {
    for (const name of namesDefined(sheet.css)) known.add(name);
    yield;
  }
  const judged = files.has(MOTIONS_FILE);
  for (const sheet of sheets) {
    for (const { path, line, name, own } of allUses([sheet]))
      if (!known.has(name) && (judged || own))
        say(path, line, `uses motion "${name}", which ${MOTIONS_FILE} does not have`);
    yield;
  }
}

const timed = /^(-webkit-)?animation(-duration|-delay|-timing-function)?$/;
const speed =
  /var\(\s*(--[\w-]+)[^()]*\)|(?:cubic-bezier|steps|linear)\([^()]*\)|(?<![\w-])-?\d*\.?\d+m?s\b|(?<![\w-])(?:ease(?:-in)?(?:-out)?|linear|step-start|step-end)(?![\w-])/g;

/** The times and easings a rule gives its motion, tokens by name. */
function speedsOf({ declarations }: Block, tokens: ReadonlyMap<string, string>): string[] {
  const found = declarations
    .filter((d) => timed.test(d.property))
    .flatMap((d) => [...d.value.matchAll(speed)])
    .map(([whole, variable]) => (variable === undefined ? whole : (tokens.get(variable) ?? `var(${variable})`)))
    .filter((v) => v !== '0s');
  return [...new Set(found)];
}

/** `--motion-fast` to `motion.fast`, for every token. */
function tokenNames(files: Files): Map<string, string> {
  try {
    const { all = {}, skins = {} } = JSON.parse(files.get('tokens.json') ?? '{}') as {
      all?: object;
      skins?: Record<string, object>;
    };
    const names = [all, ...Object.values(skins)].flatMap((set) => Object.keys(set));
    return new Map(names.map((name) => [`--${name.replaceAll('.', '-')}`, name]));
  } catch {
    return new Map();
  }
}

export interface Motion {
  name: string;
  used: { file: string; line: number; selector: string; speeds: string[] }[];
}

const MOTIONS_MAX = 100;

/** Where a move between screens takes a motion: an interaction's `move`, and design.json's. */
function movedBy(files: Files): (Motion['used'][number] & { name: string })[] {
  const written = [...files]
    .filter(([path]) => path.endsWith('interactions.json'))
    .flatMap(([file, text]) =>
      text.split('\n').flatMap((said, i) =>
        [...said.matchAll(/"move"\s*:\s*"([^"]+)"/g)].map(([, name = '']) => ({
          name,
          file,
          line: i + 1,
          selector: 'move',
          speeds: [],
        })),
      ),
    );
  const fallback = /"move"\s*:\s*"([^"]+)"/.exec(files.get('design.json') ?? '');
  if (!fallback?.[1]) return written;
  const line = (files.get('design.json') ?? '').slice(0, fallback.index).split('\n').length;
  return [...written, { name: fallback[1], file: 'design.json', line, selector: 'move', speeds: [] }];
}

/** The motions styles/motion.css names, with where each is used and at what speeds. */
export function motionsOf(files: Files): Motion[] {
  const names = motionNames(files).slice(0, MOTIONS_MAX);
  const uses = allUses(sheetsOf(files));
  const tokens = tokenNames(files);
  const moves = movedBy(files);
  return names.map((name) => ({
    name,
    used: [
      ...uses
        .filter((use) => use.name === name)
        .map(({ path, line, selector, block }) => ({
          file: path,
          line,
          selector: selector.slice(0, 200),
          speeds: speedsOf(block, tokens),
        })),
      ...moves
        .filter((move) => move.name === name)
        .map(({ file, line, selector, speeds }) => ({ file, line, selector, speeds })),
    ].slice(0, MOTIONS_MAX),
  }));
}
