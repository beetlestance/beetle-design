/* Breaks a person sorted into bug, expected or can't happen, kept by the installation. One is left
   out while it holds: until a smaller value breaks the field, the field's schema changes, or the
   comment of a bug is resolved. */
import { fingerprint, type DesignComment, type DesignSorted, type DesignSortRequest } from '@beetle-design/contracts';
import { useDesignReview } from '../reviewData.js';
import type { Design, ScreenDef } from '../model.js';
import { limitText, sized, whenOf, type Break, type Stage } from './breaks.js';
import { fieldsOf, type Field } from './fields.js';
import { useRun } from './store.js';
import type { Tried } from './link.js';
import { limitOf } from './values.js';
import type { Run } from './engine.js';

export type Answer = DesignSorted['choice'];

export const ANSWERS: Record<Answer, string> = { bug: 'Bug', expected: 'Expected', never: 'Can’t happen' };

/** Why it no longer holds, whatever is tried; undefined while it does. */
export function endedBy(entry: DesignSorted, field: Field | undefined, comments: DesignComment[]): string | undefined {
  if (!field) return 'The screen no longer shows this field.';
  if (entry.schema !== fingerprint(field.schema)) return 'Listed again: the field’s schema changed.';
  if (entry.choice !== 'bug') return undefined;
  const comment = comments.find((c) => c.id === entry.comment);
  return comment?.status === 'resolved' ? 'Listed again if it still breaks: its comment is resolved.' : undefined;
}

function covers(entry: DesignSorted, stage: Stage): boolean {
  const { size } = stage;
  const large = entry.size !== undefined && size !== undefined && size >= entry.size;
  // What cannot happen at one size cannot at a larger one either, whatever it breaks there.
  if (entry.choice === 'never' && large) return true;
  return entry.problem === stage.key && (large || (entry.size === undefined && size === undefined));
}

export interface Sorting {
  entries: DesignSorted[];
  comments: DesignComment[];
}

/** What was said of a field on a screen, as far as it still holds. */
const holding = (field: Field, screen: string, { entries, comments }: Sorting) =>
  entries.filter((e) => e.screen === screen && e.field === field.name && endedBy(e, field, comments) === undefined);

export const sortedAs = (stage: Stage, screen: string, sorting: Sorting): DesignSorted | undefined =>
  holding(stage.field, screen, sorting).find((e) => covers(e, stage));

/** What was said of the very value a link names; it needs no run. */
export const saidOf = ({ field, value, size }: Tried, screen: string, sorting: Sorting): DesignSorted | undefined =>
  holding(field, screen, sorting).find((e) => e.value === value.id && e.size === size);

/** What is left to sort, by field. */
export const unsorted = (breaks: Break[], screen: string, sorting: Sorting): Break[] =>
  breaks.flatMap(({ field, stages }) => {
    const left = stages.filter((s) => !sortedAs(s, screen, sorting));
    return left.length > 0 ? [{ field, stages: left }] : [];
  });

const NONE: never[] = [];

/** What a screen's run has left to sort. */
export function leftOf(run: Run | undefined, screen: string, sorting: Sorting) {
  const all = run?.breaks ?? NONE;
  const breaks = unsorted(all, screen, sorting);
  const count = (list: Break[]) => list.reduce((n, b) => n + b.stages.length, 0);
  return { run, breaks, sorted: count(all) - count(breaks) };
}

/** A screen's run with what is left to sort. */
export function useLeft(project: string, design: Design, screen: ScreenDef) {
  const run = useRun(design.versionId, screen.id);
  const { data } = useDesignReview(project);
  const sorting: Sorting = { entries: data?.sorted ?? NONE, comments: data?.comments ?? NONE };
  return { ...leftOf(run, screen.id, sorting), sorting };
}

/** What to look at after a break is sorted: the field's next one, else the next field's. */
export function nextAfter(stage: Stage, breaks: Break[], screen: string, sorting: Sorting): Stage | undefined {
  const at = breaks.findIndex((b) => b.field.name === stage.field.name);
  const inOrder = [...breaks.slice(at), ...breaks.slice(0, at)];
  return unsorted(inOrder, screen, sorting)[0]?.stages[0];
}

/** The limit that would rule a break out: one less than what breaks, when the schema allows that little. */
export function limitFor({ size, field, value }: Stage): DesignSortRequest['limit'] {
  const { name } = limitOf(field);
  return size !== undefined && size > (value.size?.min ?? 1) ? { name, value: size - 1 } : undefined;
}

export const saysOf = (stage: Stage) => `${whenOf(stage)}: ${stage.message}`.slice(0, 400);

/** The comment a bug starts with; the reader can change it. */
export function commentOf(stage: Stage, value: string): string {
  const { field, viewport, message, found, size, fits } = stage;
  const shown = value.length > 200 ? `${value.slice(0, 199)}…` : value;
  return [
    `${field.name}: ${whenOf(stage).toLowerCase()}, ${message.charAt(0).toLowerCase()}${message.slice(1).replace(/\.$/, '')} (${found}).`,
    `Seen at ${viewport.label}, ${viewport.width} px, with ${shown}.`,
    size !== undefined && fits !== undefined ? `Fits up to ${sized(stage.value, fits)}.` : '',
    limitText(field) ?? '',
  ]
    .filter(Boolean)
    .join(' ');
}

export const fieldNamed = (design: Design, screen: ScreenDef | undefined, name: string) =>
  screen && fieldsOf(design, screen).find((f) => f.name === name);
