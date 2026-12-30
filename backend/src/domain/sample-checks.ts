/* What a component's sample must hold (docs/system/design-structure.md#samples): one of each block,
   an object of content, and uses of the component itself. The files have passed the other checks, and
   are read as written, so that lines are the file's own. Pure. */
import { usedBy } from '@beetle-design/contracts/attributes';
import { SAMPLE_LIMIT, SAMPLED, sampleBlocks, type SampleBlock } from '@beetle-design/contracts/sample';
import type { Element } from './design-html.js';
import { useProblems } from './design-parts.js';
import type { Reading } from './design-reading.js';
import type { DesignProblem, DesignText } from './design.js';

type Say = (line: number, message: string) => void;

const isObject = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);

const NAMED = /([a-z0-9-]+)\.html$/;
const DRAWN = /^(components|patterns|layouts)\/|^screens\/[^/]+\/components\//;

function dataProblem({ text, line }: SampleBlock, say: Say) {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return say(line, 'has a data-sample script that is not valid JSON');
  }
  if (!isObject(value)) say(line, 'has a data-sample script that is not a JSON object');
}

/** The sample's template, as the file's parse found it. */
const sampleRoot = (elements: readonly Element[]) =>
  elements.find((e) => !e.parent && e.tag === 'template' && e.attrs.has('data-sample'));

interface Sampled {
  file: DesignText;
  name: string;
  /** By component, pattern or layout name, the slots it offers. */
  slots: ReadonlyMap<string, Set<string>>;
}

function useOf({ file, slots }: Sampled, el: Element, say: Say) {
  const used = usedBy(el.tag);
  if (used === undefined) return;
  if (!slots.has(used)) return say(el.line, `uses <${el.tag}> in its sample, which no file defines`);
  const offered = new Map([[`components/${used}.html`, slots.get(used) as Set<string>]]);
  useProblems({ ...file, elements: [] }, el, offered, (_path, line, message) => say(line, message));
}

/** The top level holds uses of this component only; what they hold is theirs. */
function markupProblems(sampled: Sampled, root: Element, say: Say) {
  const { name } = sampled;
  if (root.text) say(root.line, `has text directly in its sample, which holds only uses of <ui-${name}>`);
  for (const top of root.children)
    if (usedBy(top.tag) !== name)
      say(top.line, `has <${top.tag}> at the top of its sample, which holds only uses of <ui-${name}>`);
  const within = [...root.children];
  for (let el = within.shift(); el; el = within.shift()) {
    useOf(sampled, el, say);
    within.push(...el.children);
  }
}

function fileProblems(sampled: Sampled, blocks: readonly SampleBlock[], reading: Reading, say: Say) {
  const { file } = sampled;
  const [first] = blocks as [SampleBlock];
  if (!SAMPLED.test(file.path)) return say(first.line, 'has a data-sample; only a component or a pattern has a sample');
  for (const kind of ['markup', 'data'] as const) {
    const [one, second] = blocks.filter((b) => b.kind === kind);
    if (second) say(second.line, `has a second sample ${kind === 'markup' ? '<template>' : '<script>'}`);
    if (one && kind === 'data') dataProblem(one, say);
  }
  if (blocks.reduce((sum, b) => sum + b.text.length, 0) > SAMPLE_LIMIT)
    say(first.line, `has a sample larger than ${SAMPLE_LIMIT / 1024} KiB`);
  const root = sampleRoot(reading.parse(file.text));
  if (root) markupProblems(sampled, root, say);
}

/** The names a use may take, each with the slots its template offers. */
function slotsOf(files: readonly DesignText[], reading: Reading): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const { path, text } of files) {
    const name = NAMED.exec(path)?.[1];
    if (name === undefined || !DRAWN.test(path)) continue;
    const slots = reading.parse(text).flatMap((e) => (e.tag === 'slot' ? (e.attrs.get('name') ?? []) : []));
    out.set(name, new Set(slots));
  }
  return out;
}

export function sampleProblems(files: readonly DesignText[], reading: Reading, problems: DesignProblem[]): void {
  const sampled = files.filter((f) => f.path.endsWith('.html') && f.text.includes('data-sample'));
  if (sampled.length === 0) return;
  const slots = slotsOf(files, reading);
  for (const file of sampled) {
    const blocks = sampleBlocks(file.text);
    if (blocks.length === 0) continue;
    const say: Say = (line, message) => {
      if (problems.length < 50) problems.push({ path: file.path, line, message });
    };
    fileProblems({ file, name: NAMED.exec(file.path)?.[1] ?? '', slots }, blocks, reading, say);
  }
}
