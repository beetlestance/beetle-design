/* What Checks says of how a design's files are written (docs/system/web.md#checks): one warning for a
   rule and a file, with how often and the first few places. */
import { blankSample } from '@beetle-design/contracts/sample';
import { counted, type Problem } from '../../checks/problems.js';
import { isPiece, type ComponentIndex } from '../componentUses.js';
import { COMPONENTS_ROW, type Spot } from '../componentFiles.js';
import { sourceOf, type Design } from '../model.js';
import { STYLES_ROW } from '../stylesInUse/problems.js';
import type { Node } from './markup.js';
import { read } from './reading.js';
import { findingsIn, type Advice, type Place, type RuleFinding } from './rules.js';

/** Files of one rule listed, and places of one finding shown. */
const LISTED = 20;
const SHOWN = 6;

export interface WrittenPlace {
  path: string;
  line: number;
  /** The line itself. */
  text: string;
  /** The element, where it can be shown on its screen or in its component. */
  spot: Spot | undefined;
}

export type StructureProblem = Problem & { source: 'structure'; at: WrittenPlace[]; advice: Advice };

const screenOf = (path: string) => /^screens\/([^/]+?)(?:\.html$|\/)/.exec(path)?.[1];

function rowOf(path: string): string {
  if (path.startsWith('styles/')) return STYLES_ROW;
  return screenOf(path) ?? COMPONENTS_ROW;
}

/** The states that every `data-when` around an element allows. */
function statesOf(node: Node): string[] | null {
  let allowed: string[] | null = null;
  for (let el: Node | undefined = node; el; el = el.parent) {
    const when = el.attrs.get('data-when');
    if (!when?.startsWith('state:')) continue;
    const said = when.slice('state:'.length).trim().split(/\s+/);
    allowed = allowed === null ? said : (allowed as string[]).filter((s) => said.includes(s));
  }
  return allowed;
}

/** The element itself, or the nearest around it that has an id. */
function idOf(node: Node | undefined): string | undefined {
  for (let el = node; el; el = el.parent) if (el.attrs.get('data-id')) return el.attrs.get('data-id');
  return undefined;
}

function spotOf(design: Design, path: string, node: Node | undefined): Spot | undefined {
  const id = idOf(node);
  if (!node || id === undefined) return undefined;
  const label = [node.tag, ...node.classes.slice(0, 2)].join('.');
  const screen = screenOf(path);
  if (screen !== undefined) {
    const first = design.folders?.shown[screen]?.[id];
    return { file: { screen }, id, states: first === undefined ? statesOf(node) : [first], label };
  }
  const component = /^components\/(?:.*\/)?([^/]+)\.html$/.exec(path)?.[1];
  return component === undefined ? undefined : { file: { component }, id, states: null, label };
}

function placeOf(design: Design, path: string, lines: readonly string[], { line, node }: Place): WrittenPlace {
  return { path, line, text: (lines[line - 1] ?? '').trim().slice(0, 200), spot: spotOf(design, path, node) };
}

function problem(
  design: Design,
  { rule, path, title, fix, source, places }: RuleFinding,
  text: string,
): StructureProblem {
  const lines = text.split('\n');
  const shown = places.slice(0, SHOWN);
  const where = shown.map(({ line }) => line).join(', ');
  const more = places.length > SHOWN ? ` and ${places.length - SHOWN} more` : '';
  return {
    source: 'structure',
    key: `${rowOf(path)}|${rule}:${path}`,
    screen: rowOf(path),
    severity: 'warning',
    kind: 'Structure',
    title: `${title} · ${path}`,
    where: `Line ${where}${more} · ${fix} (${source.name})`,
    places: shown.map(({ line }, at) => ({ key: String(at), label: `Line ${line}` })),
    advice: source,
    at: shown.map((place) => placeOf(design, path, lines, place)),
  };
}

/** The files with the most, and one line for how many more there are. */
function capped(rule: string, found: StructureProblem[]): StructureProblem[] {
  if (found.length <= LISTED) return found;
  const [first] = found as [StructureProblem];
  const rest: StructureProblem = {
    ...first,
    key: `${COMPONENTS_ROW}|more|${rule}`,
    screen: COMPONENTS_ROW,
    title: `${counted(found.length - LISTED, 'more file')} with the same: ${first.title.split(' · ')[0]?.replace(/^\d[\d,]* /, '')}`,
    where: `Only the ${LISTED} with the most are listed`,
    places: [],
    at: [],
  };
  return [...found.slice(0, LISTED), rest];
}

/** Stops after each file, for the caller to let the page go on. */
export function* readStructure(design: Design, index: ComponentIndex): Generator<undefined, StructureProblem[]> {
  const files = sourceOf(design);
  if (!files) return [];
  // A component is judged where it is drawn: on screens, or on its own page from its sample.
  const drawn = (name: string) => design.screens.length === 0 || Object.hasOwn(design.samples, name);
  const uses = (name: string) => drawn(name) || isPiece(design, name) || (index.get(name)?.screens.length ?? 1) > 0;
  // A sample's words are content, which the rules for markup say nothing of.
  const unsampled = new Map([...files].map(([path, text]) => [path, blankSample(text)]));
  const reading = yield* read(unsampled, uses);
  const found: RuleFinding[] = [];
  for (const source of reading.sources) {
    found.push(...findingsIn(source, reading));
    yield;
  }
  const rules = [...new Set(found.map((f) => f.rule))];
  return rules.flatMap((rule) =>
    capped(
      rule,
      found
        .filter((f) => f.rule === rule)
        .sort((a, b) => b.places.length - a.places.length)
        .map((f) => problem(design, f, files.get(f.path) ?? '')),
    ),
  );
}
