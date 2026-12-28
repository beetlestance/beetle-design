/* Notes for the builder (`builderNotes`) in a handoff: from the fields its screens show, each screen
   with the kinds its own content gives them. */
import { contentOf } from '@beetle-design/contracts/folders';
import { builderNotes, contentFields, type DesignHandoffResponse } from '@beetle-design/contracts';
import type { Files, Parts } from './handoff-parts.js';

type Note = NonNullable<DesignHandoffResponse['notes']>[number];

export interface Shown {
  screen: { id: string; profiles: readonly string[] };
  parts: Pick<Parts, 'bound'>;
}

const json = (files: Files, path: string) => JSON.parse(files.get(path) ?? 'null') as unknown;

/** The fields one screen shows: a key in a list's rows is the row's own field where there is one. */
function fieldsOn(files: Files, schema: unknown, { screen, parts }: Shown) {
  const profile = screen.profiles.includes('ideal') ? 'ideal' : screen.profiles[0];
  const all = contentFields(schema, contentOf(files, { screen: screen.id, profile: profile ?? 'ideal' }) ?? {});
  const names = new Set(all.map((f) => f.name));
  const shown = new Set(
    parts.bound.map(({ list, key, full }) =>
      list !== null && names.has(`${list}.${key}`) ? `${list}.${key}` : (full ?? key),
    ),
  );
  return all.filter((f) => shown.has(f.name) && f.name.length <= 200);
}

export function notesOf(files: Files, screens: readonly Shown[]): Note[] {
  const schema = json(files, 'content.schema.json');
  const found = new Map<Note['id'], Note>();
  for (const shown of screens)
    for (const { id, text, fields } of builderNotes(fieldsOn(files, schema, shown))) {
      const note = found.get(id) ?? { id, text, fields: [], screens: [] };
      note.fields = [...new Set([...note.fields, ...fields])].slice(0, 2000);
      note.screens.push(shown.screen.id);
      found.set(id, note);
    }
  return [...found.values()];
}
