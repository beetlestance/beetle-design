/* The value on view, in the link (`?try=inbox.count~word~11`), so whoever opens it sees the same
   page without trying anything. */
import { useMemo } from 'react';
import type { Design, ScreenDef } from '../model.js';
import type { Change } from '../view.js';
import { sized, type Break, type Stage } from './breaks.js';
import { profileOf, type Run } from './engine.js';
import { fieldsOf, type Field } from './fields.js';
import { valuesOf, withValue, type Fixture, type Value } from './values.js';

export interface Tried {
  field: Field;
  value: Value;
  size: number | undefined;
  /** "11 characters", or the value's name. */
  label: string;
  fixture: Fixture;
}

const written = (field: Field, value: Value, size: number | undefined) =>
  [field.name, value.id, ...(size === undefined ? [] : [size])].join('~');

/** What the link changes to show a value of a screen; at the viewport it broke in. */
export const linkTo = (screen: ScreenDef, stage: Stage, size = stage.size): Change => ({
  try: written(stage.field, stage.value, size),
  state: stage.field.state.id,
  profile: profileOf(screen),
  vp: stage.viewport.id,
  panel: 'checks',
  finding: undefined,
});

function parse(design: Design, screen: ScreenDef, text: string): Tried | undefined {
  const [name, id, size] = text.split('~');
  const field = fieldsOf(design, screen).find((f) => f.name === name);
  const value = field && valuesOf(field).find((v) => v.id === id);
  const fixture = design.fixtures[profileOf(screen)];
  if (!field || !value || !fixture) return undefined;
  const n = Number(size);
  if (value.size && !(Number.isInteger(n) && n >= 0 && n <= value.size.max)) return undefined;
  const changed = withValue(design.schema, fixture, field, value, n);
  const at = value.size ? n : undefined;
  return (
    changed && { field, value, size: at, label: at === undefined ? value.label : sized(value, at), fixture: changed }
  );
}

/** The value the link names; undefined for none, or for one this version does not have. */
export const useTried = (design: Design, screen: ScreenDef, text: string | null) =>
  useMemo(() => (text === null ? undefined : parse(design, screen, text)), [design, screen, text]);

/** The break on view and which of its sizes; none while the screen was not tried here. */
export function shownOf(run: Run | undefined, tried: Tried | undefined) {
  const found: Break | undefined = tried && run?.breaks.find((b) => b.field.name === tried.field.name);
  const stage = found?.stages.find((s) => s.value.id === tried?.value.id && s.size === tried.size);
  const fine = found?.stages.find((s) => s.value.id === tried?.value.id && s.fits === tried.size);
  return { found, stage: stage ?? fine, fits: !stage && fine !== undefined };
}

export type Shown = ReturnType<typeof shownOf>;
