/* What Break UI asks of a screen kept as a folder. Its fields are the keys it binds, described by the
   schema or not; a field is tried in a state that reads it; and a value is put over that state's own
   content, so that it is what is drawn there and the rest the state says stays. */
import { contentFields, isRecord, readPath, type ContentField } from '@beetle-design/contracts';
import { contentAt, readBy } from '../folders.js';
import type { Design, ScreenDef, StateDef } from '../model.js';
import type { Bound } from './bound.js';
import type { Content, Fixture } from './fixture.js';
import { shapeOf } from './shape.js';

/** Whether this content has the field, for a row's field in a row of its list. */
function has(content: unknown, { list, key, name }: Pick<ContentField, 'list' | 'key' | 'name'>): boolean {
  if (list === null) return readPath(content, name) !== undefined;
  const rows = readPath(content, list);
  return Array.isArray(rows) && rows.some((row) => readPath(row, key) !== undefined);
}

/** The same of a state's files, the later winning, without putting them together. */
function reads(layers: readonly unknown[], field: ContentField): boolean {
  const at = field.list ?? field.name;
  const last = layers.findLast((layer) => readPath(layer, at) !== undefined);
  return last !== undefined && has(last, field);
}

/** Every field bound, from the schema and the content. What only the words files hold is the
    interface's own, as a label is. */
export function folderFields(
  design: Design,
  { screen, profile }: { screen: ScreenDef; profile: string },
  bound: readonly Bound[],
): ContentField[] {
  const { words, data } = readBy(design, screen.id, profile);
  const layers = [contentAt(design, screen.id, profile), ...words, ...data];
  const paths = bound.flatMap((b) => [b.full, ...(b.list === null ? [] : [`${b.list}.${b.key}`])]);
  const shaped = shapeOf(
    design.schema,
    layers,
    [...new Set(paths)].map((path) => path.split('.')),
  );
  if (!shaped || !isRecord(shaped.demo)) return [];
  return contentFields(shaped.schema, shaped.demo).map((f) =>
    words.some((w) => has(w, f)) && !data.some((d) => has(d, f)) ? { ...f, copy: true } : f,
  );
}

/** States that draw what this one does. */
function alike(design: Design, screen: ScreenDef, state: StateDef): StateDef[] {
  const pages = design.folders?.pages[screen.id] ?? {};
  const html = pages[state.id]?.html;
  return [state, ...screen.states.filter((s) => s !== state && s.open === state.open && pages[s.id]?.html === html)];
}

/** The state a field is tried in: one that draws it and reads it, else the first that draws it. */
export function stateFor(
  design: Design,
  { screen, profile }: { screen: ScreenDef; profile: string },
  field: ContentField,
  bindings: readonly StateDef[],
): StateDef {
  const { of } = readBy(design, screen.id, profile);
  for (const binding of new Set(bindings)) {
    const found = alike(design, screen, binding).find((s) => reads(of(s.id), field));
    if (found) return found;
  }
  return bindings[0] as StateDef;
}

/** A list a state leaves without rows is what that state says. */
const filled = (v: unknown) => v !== undefined && !(Array.isArray(v) && v.length === 0);

/** The content a state is tried over, and which fields a whole set fills there: those the state has,
    so that a set does not bring in what another state is about. */
export function onState<T extends Content>(
  design: Design,
  { screen, profile }: { screen: ScreenDef; profile: string },
  base: T,
): (state: string) => T {
  const known = new WeakMap<Fixture, T>();
  const { words, data } = readBy(design, screen.id, profile);
  const somewhere = new Set(base.fields.filter((f) => [...words, ...data].some((l) => has(l, f))));
  return (state) => {
    const fixture = contentAt(design, screen.id, profile, state) ?? base.fixture;
    const holds = (f: ContentField) => !somewhere.has(f) || filled(readPath(fixture, f.list ?? f.name));
    const made = known.get(fixture) ?? { ...base, fixture, holds };
    known.set(fixture, made);
    return made;
  };
}
