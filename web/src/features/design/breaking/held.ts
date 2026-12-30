/* What held up: the fields that were tried and did not break, each with what fits. The interface's
   own words are said together, those of the navigation apart. */
import { own, typeOf, type ContentField } from '@beetle-design/contracts';
import { anchorKey } from '../../../../frame/protocol.js';
import type { Held } from './findings.js';
import { nameOf } from './say.js';
import type { ScreenContent } from './screen.js';
import { valuesOf, type Value } from './values.js';

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const sorted = (numbers: number[]) => [...new Set(numbers)].sort((a, b) => a - b);

function rowsLine(values: Value[]): string {
  const rows = sorted(values.map((v) => v.at)).map((n) => n.toLocaleString('en'));
  return `${list.format(rows)} ${rows.length === 1 && rows[0] === '1' ? 'row fits' : 'rows fit'}`;
}

/** A number's value is named by the number itself. */
function numbersLine(values: Value[]): string {
  const all = sorted(values.map((v) => Number(v.id))).map((n) => n.toLocaleString('en'));
  if (all.length === 1) return `${all[0]} fits`;
  return all.length > 3 ? `Numbers from ${all[0]} to ${all.at(-1)} fit` : `${list.format(all)} fit`;
}

function textLine(values: Value[]): string {
  const longest = Math.max(0, ...values.map((v) => v.size?.max ?? 0));
  const none = values.some((v) => v.id === 'empty');
  if (longest === 0) return 'A missing value fits';
  return `${longest} ${longest === 1 ? 'character fits' : 'characters fit'}${none ? ', and so does nothing' : ''}`;
}

function lineOf(field: ContentField, values: Value[]): string {
  if (Array.isArray(own(field.schema, 'enum')))
    return values.length === 1 ? 'Its one choice fits' : `All ${values.length} choices fit`;
  const type = typeOf(field.schema);
  if (type === 'boolean') return 'On and off both fit';
  if (type === 'array') return rowsLine(values);
  return type === 'string' ? textLine(values) : numbersLine(values);
}

/** One line for the interface's own words in a place; `rest` when some of them broke. */
function wordsLine(fields: ContentField[], broken: ReadonlySet<string>, names: [string, string], line: string): Held[] {
  const held = fields.filter((f) => !broken.has(f.name));
  if (held.length === 0) return [];
  return [{ name: held.length === fields.length ? names[0] : names[1], line }];
}

export function heldOf(
  content: ScreenContent,
  broken: ReadonlySet<string>,
  unseen: readonly string[],
  largestText = 200,
): Held[] {
  // Only what was tried is claimed: at 100 % no larger text is.
  const line = largestText === 100 ? 'Holds at 320 px' : `Holds at 320 px and at ${largestText}\u00a0% text`;
  // One with nothing to try it with did not hold up anything.
  const tried = content.fields.filter((f) => valuesOf(f).length > 0 && !unseen.includes(f.name));
  const inNavigation = (f: ContentField) =>
    (content.at.get(f.name) ?? []).some((chain) => chain.some((a) => content.navigation.has(anchorKey(a))));
  const words = tried.filter((f) => f.copy);
  const data = tried
    .filter((f) => !f.copy && !broken.has(f.name))
    .map((f) => ({ name: nameOf(content, f.name), line: lineOf(f, valuesOf(f)) }));
  return [
    ...data,
    ...wordsLine(words.filter(inNavigation), broken, ['Navigation', 'The rest of the navigation'], line),
    ...wordsLine(
      words.filter((f) => !inNavigation(f)),
      broken,
      ['Labels', 'The other labels'],
      line,
    ),
  ];
}
