/* The motion list's rows, in the reader's words. */
import type { MotionPart, MotionValue } from '../../../frame/motion-protocol.js';
import type { Motion } from './useMotion.js';

export interface MotionLine {
  label: string;
  token?: string | null | undefined;
  raw: string;
  /** The design has such tokens, and none gives this value. */
  loose?: boolean;
}

export interface MotionRow {
  /** Null for the whole move. */
  id: string | null;
  name: string;
  what: string;
  lines: MotionLine[];
  /** How long it takes, its delay included. */
  total: number;
}

/** What an element of the page is called. */
export type Named = (part: NonNullable<MotionPart['part']>) => string;

const totalOf = ({ delay, duration }: MotionPart) => delay + duration;

const ON: Partial<Record<MotionPart['kind'], string>> = {
  hover: 'On hover',
  press: 'On press',
  enter: 'On enter',
  change: 'On change',
};

/** "Tool dock", of the name `tool-dock`. */
const inWords = (name: string) => name.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

function nameOf(part: MotionPart, named: Named, from: (id: string) => string): string {
  // The designer's own name for what moves says more than the element that has it.
  if (part.name) return inWords(part.name);
  if (part.part) return named(part.part);
  if (part.kind === 'page') return 'Page';
  if (part.kind === 'from') return `From ${from(part.id)}`;
  return ON[part.kind] ?? part.kind;
}

const VERBS: [RegExp, string][] = [
  [/position/, 'moves'],
  [/translate|transform|left|top/, 'slides'],
  [/scale/, 'grows'],
  [/opacity/, 'fades'],
  [/width|height/, 'resizes'],
];
/** A box that goes from one place or size to another is said neither to arrive nor to leave. */
const BETWEEN = new Set(['moves', 'resizes']);

/** An element whose opacity changes part way only fades. */
function faded({ kind, change }: MotionPart): string | undefined {
  if (change.startsWith('1 →')) return 'fades out';
  return kind === 'part' && change !== '0 → 1' ? 'fades' : undefined;
}

/** "slides in", "fades in"; else the property that changes. */
function verbOf(part: MotionPart): string {
  const { kind, property } = part;
  if (kind === 'hover' || kind === 'press' || kind === 'change') return property;
  const verb = VERBS.find(([of]) => of.test(property))?.[1];
  if (!verb) return property;
  if (BETWEEN.has(verb)) return verb;
  const said = verb === 'fades' ? faded(part) : undefined;
  return said ?? `${verb} ${kind === 'leaving' ? 'out' : 'in'}`;
}

const AT_ONCE: Partial<Record<MotionPart['kind'], string>> = {
  hover: 'changes at once',
  press: 'changes at once',
  change: 'changes at once',
  leaving: 'leaves at once',
};

const valueLine = (label: string, { said, token, loose }: MotionValue): MotionLine => ({
  label,
  token,
  raw: said,
  loose,
});

function linesOf(part: MotionPart): MotionLine[] {
  const { values, property, change, delay, kind } = part;
  if (!values) return [];
  return [
    { label: 'Property', raw: [property, change].filter(Boolean).join(' · ') },
    valueLine('Duration', values.duration),
    valueLine('Easing', values.easing),
    ...(delay > 0 ? [valueLine('Delay', values.delay)] : []),
    { label: 'Reduced', raw: AT_ONCE[kind] ?? 'appears at once' },
  ];
}

function partRow(part: MotionPart, named: Named, from: (id: string) => string): MotionRow {
  return {
    id: part.id,
    name: nameOf(part, named, from),
    what: part.values ? `${verbOf(part)} · ${part.values.duration.said}` : 'not seen yet',
    lines: linesOf(part),
    total: totalOf(part),
  };
}

function wholeRow(parts: MotionPart[], move: Motion['move']): MotionRow {
  const longest = parts.reduce((a, b) => (totalOf(b) > totalOf(a) ? b : a));
  const total = totalOf(longest);
  const said = `${Math.round(total)} ms`;
  // A token names the longest part's duration only where no delay adds to it.
  const duration = longest.delay === 0 ? longest.values?.duration : undefined;
  return {
    id: null,
    name: 'Whole move',
    what: move ? `${move.from} to ${move.to} · ${said}` : said,
    lines: [
      ...(move
        ? [
            { label: 'From', raw: move.from },
            { label: 'To', raw: move.to },
          ]
        : []),
      { label: 'Parts', raw: String(parts.length) },
      duration ? valueLine('Duration', duration) : { label: 'Duration', raw: said },
    ],
    total,
  };
}

/** Play's list: the whole move, then each thing that moved. */
export const playRows = ({ parts, move }: Pick<Motion, 'parts' | 'move'>, named: Named): MotionRow[] =>
  parts.length === 0 ? [] : [wholeRow(parts, move), ...parts.map((part) => partRow(part, named, String))];

/** Inspect's: what the part, or the page, can do. `from` names a row of the page's. */
export const inspectRows = (parts: MotionPart[], named: Named, from: (id: string) => string): MotionRow[] =>
  parts.map((part) => partRow(part, named, from));
