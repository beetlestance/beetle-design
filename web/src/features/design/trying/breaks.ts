/* What a value broke: the frame's findings that the page as designed does not have, put on the
   element that shows the value and on what it pushes, covers or touches. */
import { anchorKey, type Anchor, type FrameFinding, type Severity } from '../../../../frame/protocol.js';
import type { Viewport } from '../checkStore.js';
import type { Field } from './fields.js';
import { limitOf, type Value } from './values.js';

const SIDEWAYS = 'page-scrolls-sideways';
const TOUCHES = 'touches-neighbour';

/** One thing wrong with a page, as it is told. */
export interface Problem {
  rule: string;
  severity: Severity;
  message: string;
  found: string;
  /** The element that shows the value, when it is not itself named as broken. */
  changed: Anchor | null;
  broken: Anchor[];
  /** What it also touches, on an error. */
  touches: Anchor[];
}

/** The first size, or the value, from which one rule breaks for one field. */
export interface Stage extends Problem {
  key: string;
  field: Field;
  value: Value;
  size: number | undefined;
  /** The largest size with nothing wrong. */
  fits: number | undefined;
  viewport: Viewport;
  /** Each viewport it breaks in, with the size it breaks from there. */
  from: { viewport: Viewport; size: number | undefined; value: Value }[];
}

/** One line per field: what goes wrong first comes first. */
export interface Break {
  field: Field;
  stages: Stage[];
}

const keyOf = (f: FrameFinding) => `${f.rule}|${f.anchor ? anchorKey(f.anchor) : 'page'}`;
export const keysOf = (findings: FrameFinding[]) => new Set(findings.map(keyOf));

export const elementNames = (anchors: Anchor[]) => anchors.map((a) => `el:${a.id}`).join(' and ');

const anchorsOf = (findings: FrameFinding[]) => {
  const all = new Map(findings.flatMap((f) => (f.anchor ? [[anchorKey(f.anchor), f.anchor] as const] : [])));
  return [...all.values()].slice(0, 4);
};

function messageOf({ rule, message }: FrameFinding, broken: Anchor[], own: boolean): string {
  if (rule === TOUCHES) return `Leaves no space beside ${elementNames(broken)}.`;
  if (own) return rule === SIDEWAYS ? 'The page scrolls sideways.' : message;
  return rule === SIDEWAYS
    ? `Pushes ${elementNames(broken)} off the page, which now scrolls sideways.`
    : `At ${elementNames(broken)}: ${message}`;
}

const isIn = (list: Anchor[], a: Anchor) => list.some((b) => anchorKey(b) === anchorKey(a));

function problemOf(rule: string, all: FrameFinding[], subject: Anchor | null, touched: Anchor[]): Problem {
  // A rule breaks in many places at once: the value's own element speaks for it.
  const mine = subject && all.find((f) => f.anchor && isIn([subject], f.anchor));
  const said = mine ?? (all[0] as FrameFinding);
  const broken = anchorsOf(rule === SIDEWAYS || rule === TOUCHES ? all : [said]);
  const own = subject === null || broken.length === 0 || isIn(broken, subject);
  return {
    rule,
    severity: said.severity,
    message: messageOf(said, broken, own),
    found: said.found,
    changed: own && broken.length > 0 ? null : subject,
    broken,
    touches: rule === TOUCHES ? [] : touched.filter((a) => !isIn(broken, a)),
  };
}

/** One problem per rule, errors first, and those on the changed element itself before others. */
export function problemsOf(subject: Anchor | null, findings: FrameFinding[], before: ReadonlySet<string>): Problem[] {
  const news = findings.filter((f) => !before.has(keyOf(f)));
  const of = (rule: string) => news.filter((f) => f.rule === rule);
  const touched = anchorsOf(of(TOUCHES));
  const rank = (p: Problem) => (p.severity === 'error' ? 0 : 2) + (p.changed === null ? 0 : 1);
  return [...new Set(news.map((f) => f.rule))]
    .map((rule) => problemOf(rule, of(rule), subject, touched))
    .sort((a, b) => rank(a) - rank(b));
}

export const doesNotLoad = (reason: string): Problem => ({
  rule: 'does-not-load',
  severity: 'error',
  message: 'The page does not load.',
  found: reason,
  changed: null,
  broken: [],
  touches: [],
});

const less = (a: number | undefined, b: number | undefined) => a !== undefined && (b === undefined || a < b);

/** Values with a size share a line for each rule, told by the smallest. Each other one has its own. */
const keyFor = (rule: string, { id, size }: Value) => (size ? rule : `${rule}:${id}`);

/** Whether a text breaks only because it is as long as one that is listed. */
const isLength = (stages: Stage[], { rule, value: { length }, viewport }: NewStage) =>
  length !== undefined &&
  stages.some((s) => s.key === rule && s.from.some((f) => f.viewport.id === viewport.id && !less(length, f.size)));

type NewStage = Omit<Stage, 'key' | 'from'>;

function merged(old: Stage | undefined, stage: NewStage): Stage {
  const { viewport, size, value } = stage;
  const other = old?.from.find((f) => f.viewport.id === viewport.id);
  const least = other && !less(size, other.size) ? other : { viewport, size, value };
  const from = [...(old?.from ?? []).filter((f) => f !== other), least];
  from.sort((a, b) => a.viewport.width - b.viewport.width);
  const kept = old && !less(size, old.size) ? old : { ...stage, key: keyFor(stage.rule, stage.value) };
  return { ...kept, from };
}

/** Adds what one viewport found; a smaller size replaces the one kept for the rule. */
export function withStage(breaks: Break[], stage: NewStage): Break[] {
  const { field, rule, value } = stage;
  const known = breaks.find((b) => b.field.name === field.name);
  const all = known?.stages ?? [];
  if (isLength(all, stage)) return breaks;
  const old = all.find((s) => s.key === keyFor(rule, value));
  const stages = [...all.filter((s) => s !== old), merged(old, stage)];
  stages.sort((a, b) => (a.size ?? 0) - (b.size ?? 0));
  if (!known) return [...breaks, { field, stages }];
  return breaks.map((b) => (b === known ? { field, stages } : b));
}

export const worstOf = ({ stages }: Break): Severity =>
  stages.some((s) => s.severity === 'error') ? 'error' : (stages[0]?.severity ?? 'notice');

export const sized = (value: Value, size: number) =>
  `${size} ${value.size?.unit ?? 'character'}${size === 1 ? '' : 's'}`;

/** "From 11 characters in one word", or "With no rows". */
export const whenOf = ({ value, size }: Stage) =>
  size === undefined
    ? `With ${value.id === 'empty' ? 'nothing in it' : value.label}`
    : `From ${sized(value, size)}${value.id === 'word' ? ' in one word' : ''}`;

/** "the schema allows 16", or that it sets none; nothing for a field without a size. */
export function limitText(field: Field): string | undefined {
  const { name, value } = limitOf(field);
  const type = field.schema.type;
  if (value !== undefined) return `The schema allows ${value} (${name}).`;
  return type === 'string' || type === 'array' ? 'The schema sets no limit.' : undefined;
}
