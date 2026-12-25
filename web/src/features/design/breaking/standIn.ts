/* A stand-in for Break UI's run (step 4 removes it): what Try content's engine finds, said as
   findings. That engine tries one value of one field at a time at the narrowest and the widest
   viewport, so it gives no cause, no fix, no other condition and no "only together". */

import type { Design, ScreenDef } from '../model.js';
import { limitText, sized, type Break, type Stage } from '../trying/breaks.js';
import { profileOf, type Run } from '../trying/engine.js';
import { fieldsOf, type Field } from '../trying/fields.js';
import { limitOf, textOf, valuesOf, withValue, type Fixture } from '../trying/values.js';
import { plainName, type Finding, type Held, type Level, type ScreenResult } from './findings.js';

const LEVEL: Record<Stage['severity'], Level> = { error: 'broken', warning: 'ugly', notice: 'fragile' };

const cache = new WeakMap<ScreenDef, Field[]>();

export function fields(design: Design, screen: ScreenDef): Field[] {
  const known = cache.get(screen);
  if (known) return known;
  const found = fieldsOf(design, screen);
  cache.set(screen, found);
  return found;
}

/** Found by its id: a kept run's values have lost the function that makes them. */
export function fixtureOf(design: Design, screen: ScreenDef, field: Field, id: string, size: number | undefined) {
  const content: Fixture | undefined = design.fixtures[profileOf(screen)];
  const value = valuesOf(field).find((v) => v.id === id);
  return content && value && withValue(design.schema, content, field, value, size);
}

function limitFor({ size, field, value }: Stage): Finding['limit'] {
  const { name } = limitOf(field);
  return size !== undefined && size > (value.size?.min ?? 1) ? { name, value: size - 1 } : undefined;
}

function valueText(design: Design, screen: ScreenDef, field: Field, stage: Stage): string {
  const fixture = fixtureOf(design, screen, field, stage.value.id, stage.size);
  const text = fixture ? textOf(field, fixture).replace(/^“|”$/g, '') : stage.value.label;
  return text.length > 400 ? `${text.slice(0, 399)}…` : text;
}

/** The engine names elements by data-id, which says nothing to a reader. */
const readable = (message: string) => message.replace(/\bAt el:\S+: /g, '').replace(/\bel:[\w-]+/g, 'another element');

function findingOf(design: Design, screen: ScreenDef, stage: Stage): Finding {
  const { field, size, value, severity } = stage;
  const message = readable(stage.message);
  const first = stage.viewport.id;
  return {
    key: `${field.name}~${stage.key}`,
    level: LEVEL[severity],
    field: field.name,
    name: plainName(field.name, field.list),
    value: value.id,
    text: valueText(design, screen, field, stage),
    problem: stage.key,
    message: message.replace(/\.$/, ''),
    happens: `${message} ${stage.found}.`,
    places: [first, ...stage.from.map((f) => f.viewport.id).filter((id) => id !== first)],
    from: size === undefined ? undefined : { size, unit: value.size?.unit ?? 'character' },
    fits: stage.fits,
    cause: undefined,
    fix: undefined,
    anchors: stage.broken.length > 0 ? stage.broken : stage.changed ? [stage.changed] : [],
    state: field.state.id,
    schema: field.schema,
    limit: limitFor(stage),
  };
}

function heldOf(all: Field[], breaks: Break[], unseen: string[]): Held[] {
  const broken = new Set(breaks.map((b) => b.field.name));
  return all
    .filter((f) => !broken.has(f.name) && !unseen.includes(f.name))
    .map((f) => {
      const n = valuesOf(f).length;
      const said = n === 0 ? 'No value to try' : `${n} ${n === 1 ? 'value' : 'values'} tried, nothing broke`;
      const top = valuesOf(f).find((v) => v.size);
      const longest = top?.size ? `, up to ${sized(top, top.size.max)}` : '';
      const limit = limitText(f) ?? '';
      return { name: plainName(f.name, f.list), line: `${said}${longest}. ${limit}`.trim() };
    });
}

/** The narrowest and the widest, as the engine looks. */
function lookedAt({ file }: Design): Design['file']['viewports'] {
  const sorted = [...file.viewports].sort((a, b) => a.width - b.width);
  return sorted.length > 1 ? [sorted[0] as (typeof sorted)[number], sorted.at(-1) as (typeof sorted)[number]] : sorted;
}

function triedLine(design: Design): string {
  const widths = lookedAt(design).map((v) => v.width);
  return `Tried long, empty and unusual values, one at a time, at ${widths.join(' and ')} px.`;
}

/** A run stopped before its first value is as good as none. */
const ran = (run: Run | undefined) => (run && !(run.state === 'stopped' && run.done === 0) ? run : undefined);

function fromRun(design: Design, screen: ScreenDef, run: Run) {
  return {
    state: run.state,
    done: run.fieldsDone,
    findings: run.breaks.flatMap((b) => b.stages.map((stage) => findingOf(design, screen, stage))),
    held: run.state === 'done' ? heldOf(fields(design, screen), run.breaks, run.unseen) : [],
    unseen: run.unseen,
    unknown: run.unknown,
    reason: run.reason,
  };
}

const NOT_RUN = { state: 'none', done: 0, findings: [], held: [], unseen: [], unknown: [], reason: null } as const;

export function resultOf(design: Design, screen: ScreenDef, last: Run | undefined): ScreenResult {
  const run = ran(last);
  return {
    ...(run ? fromRun(design, screen, run) : { ...NOT_RUN, findings: [], held: [], unseen: [], unknown: [] }),
    fields: fields(design, screen).length,
    tried: triedLine(design),
    looked: lookedAt(design).map((v) => v.id),
  };
}
