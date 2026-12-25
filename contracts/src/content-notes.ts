/* Notes for the builder: what the product's own code must handle for the kinds of content a screen
   or a design shows, which no amount of CSS in the design does. */
import type { ContentField } from './content-fields.js';
import { isMeasure } from './content-guess.js';
import type { ContentKind } from './content-kinds.js';

export interface BuilderNote {
  id: 'initials' | 'one' | 'numbers' | 'money' | 'dates' | 'missing';
  /** The fields it is about, by name. */
  fields: string[];
  text: string;
}

const of =
  (...kinds: ContentKind[]) =>
  (f: ContentField) =>
    f.kind !== null && kinds.includes(f.kind);

const NOTES: [BuilderNote['id'], (f: ContentField) => boolean, string][] = [
  [
    'initials',
    of('person-name'),
    'Make initials from the first and last word by grapheme, skip suffixes such as Jr or III, and show an icon when there is no name.',
  ],
  [
    'one',
    (f) => f.kind === 'count' && !isMeasure(f.demo),
    'Word each count for one and for many ("1 member", "2 members") with plural rules.',
  ],
  ['numbers', of('count', 'percentage'), 'Format numbers for the reader’s locale, so 1284 reads as 1,284.'],
  [
    'money',
    of('money'),
    'Format money with its currency and the reader’s locale, negative amounts too, and never truncate it.',
  ],
  [
    'dates',
    of('date'),
    'Format dates in the reader’s locale and time zone, and say “just now” rather than “0 seconds ago”.',
  ],
  [
    'missing',
    (f) => f.optional && f.kind !== null && f.kind !== 'list',
    'When an optional value is missing, leave its line or separator out rather than showing an empty one.',
  ],
];

/** The notes the fields call for, each with the fields it is about. */
export function builderNotes(fields: readonly ContentField[]): BuilderNote[] {
  return NOTES.flatMap(([id, about, text]) => {
    const names = fields.filter(about).map((f) => f.name);
    return names.length === 0 ? [] : [{ id, fields: names, text }];
  });
}
