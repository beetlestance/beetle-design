/* A component's sample (docs/system/design-structure.md#samples): `<template data-sample>` and
   `<script type="application/json" data-sample>` beside its template and style. Only the component's
   own page reads them, so everything else reads the file without them. Pure. */

export interface SampleBlock {
  kind: 'markup' | 'data';
  /** What it holds, and the line of the file that begins on. */
  text: string;
  line: number;
  /** The span of the whole element. */
  from: number;
  to: number;
}

/** A sample as its component's page reads it. */
export interface Sample {
  markup?: string;
  data?: string;
}

/** A file that may hold a sample: a component's or a pattern's, wherever it is kept. */
export const SAMPLED =
  /^(?:components\/(?:[a-z0-9-]+\/)?|patterns\/|screens\/[a-z0-9-]+\/components\/)([a-z0-9-]+)\.html$/;

/** The longest a component's sample blocks may be, together. */
export const SAMPLE_LIMIT = 32 * 1024;

/* A comment, or a tag with its attributes: a `>` or a `<` inside a quoted value ends nothing. */
const TOKEN = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const RAW = new Set(['script', 'style']);
const MARKED = /(?:^|\s)data-sample(?=$|[\s=/])/;
const JSON_TYPE = /(?:^|\s)type\s*=\s*(["']?)application\/json\1(?=$|[\s/])/i;

const lineAt = (text: string, at: number) => text.slice(0, at).split('\n').length;

function blockOf(text: string, kind: SampleBlock['kind'], open: RegExpExecArray, close: number, to: number) {
  const inner = open.index + open[0].length;
  return { kind, text: text.slice(inner, close), line: lineAt(text, inner), from: open.index, to };
}

interface Scan {
  text: string;
  out: SampleBlock[];
  /** How many templates the reading is in, and the sample's own while it is in that one. */
  depth: number;
  open?: RegExpExecArray | undefined;
}

/** A script or a style holds no tags: it is passed over whole, and kept when it is the sample's data.
    Answers where reading goes on. */
function rawElement({ text, out, depth }: Scan, found: RegExpExecArray): number {
  const [whole, , tag = '', attributes = ''] = found;
  const name = tag.toLowerCase();
  const end = new RegExp(`</${name}\\s*>`, 'gi');
  end.lastIndex = found.index + whole.length;
  const closed = end.exec(text);
  const to = closed ? closed.index + closed[0].length : text.length;
  const marked = depth === 0 && name === 'script' && MARKED.test(attributes) && JSON_TYPE.test(attributes);
  if (marked) out.push(blockOf(text, 'data', found, closed?.index ?? text.length, to));
  return to;
}

function templateTag(scan: Scan, found: RegExpExecArray) {
  const [whole, slash, , attributes = ''] = found;
  if (!slash) {
    if (scan.depth === 0 && MARKED.test(attributes)) scan.open = found;
    scan.depth++;
    return;
  }
  if (scan.depth === 0 || --scan.depth > 0 || !scan.open) return;
  scan.out.push(blockOf(scan.text, 'markup', scan.open, found.index, found.index + whole.length));
  scan.open = undefined;
}

/** The file's sample blocks, in order. */
export function sampleBlocks(text: string): SampleBlock[] {
  const scan: Scan = { text, out: [], depth: 0 };
  if (!text.includes('data-sample')) return scan.out;
  const token = new RegExp(TOKEN);
  for (let found = token.exec(text); found; found = token.exec(text)) {
    const name = found[2]?.toLowerCase() ?? '';
    if (RAW.has(name) && !found[1]) token.lastIndex = rawElement(scan, found);
    else if (name === 'template') templateTag(scan, found);
  }
  if (scan.open) scan.out.push(blockOf(text, 'markup', scan.open, text.length, text.length));
  return scan.out;
}

/** The whole lines a block takes, with the blank lines after it, or before it at the end of the file:
    so that a file without its sample reads as one that never had it. */
function span(text: string, { from, to }: SampleBlock): [number, number] {
  const before = text.slice(0, from);
  const start = /(^|\n)[ \t]*$/.test(before) ? before.replace(/[ \t]*$/, '').length : from;
  const after = /^[ \t]*(?:\r?\n(?:[ \t]*\r?\n)*)?/.exec(text.slice(to))?.[0].length ?? 0;
  const end = to + after;
  if (end < text.length) return [start, end];
  return [text.slice(0, start).replace(/(\r?\n)(?:[ \t]*\r?\n)*$/, '$1').length, end];
}

export interface Stripped {
  text: string;
  /** Where lines were taken out: from line `at` of what is left, `lines` more come before it. */
  cuts: { at: number; lines: number }[];
}

/** The file as everything but its component's page reads it. */
export function withoutSample(source: string): Stripped {
  let text = source;
  const cuts: Stripped['cuts'] = [];
  for (const block of sampleBlocks(source).reverse()) {
    const [from, to] = span(text, block);
    const lines = text.slice(from, to).split('\n').length - 1;
    text = text.slice(0, from) + text.slice(to);
    cuts.unshift({ at: lineAt(text, from), lines });
  }
  // Each cut was counted before the earlier ones were taken: move it back by theirs.
  let taken = 0;
  return {
    text,
    cuts: cuts.map(({ at, lines }) => {
      const moved = { at: at - taken, lines };
      taken += lines;
      return moved;
    }),
  };
}

/** The line of the file that a line of the stripped text was written on. */
export const writtenLine = (cuts: Stripped['cuts'], line: number): number =>
  cuts.reduce((sum, cut) => (line >= cut.at ? sum + cut.lines : sum), line);

/** The file with its sample blocks emptied of everything but their line breaks, for a check that
    reads the component and says where. */
export function blankSample(source: string): string {
  return sampleBlocks(source).reduceRight(
    (text, { from, to }) => text.slice(0, from) + text.slice(from, to).replace(/[^\n]/g, '') + text.slice(to),
    source,
  );
}

/** What the file's sample says; undefined for a file without one. */
export function sampleOf(source: string): Sample | undefined {
  const blocks = sampleBlocks(source);
  if (blocks.length === 0) return undefined;
  const first = (kind: SampleBlock['kind']) => blocks.find((b) => b.kind === kind)?.text;
  const [markup, data] = [first('markup'), first('data')];
  return { ...(markup !== undefined && { markup }), ...(data !== undefined && { data }) };
}
