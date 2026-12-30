/* A break in plain words: a few for a line, a sentence for what happens, and the value that did it. */
import { isRecord, readPath, type ContentField } from '@beetle-design/contracts';
import type { Anchor, Rule } from '../../../../frame/protocol.js';
import { depthIn, fieldOn } from './near.js';
import type { Observed } from './observed.js';
import { withUses } from './rounds.js';
import { partsOfPlace, plainName } from './findings.js';
import type { ScreenContent } from './screen.js';

/** For the field's own element, then for another one that it breaks: the line, then the sentence
    with `{s}` for the field and `{o}` for the other. */
type Said = [own: string, ownWhole: string, other: string, otherWhole: string];

const SIDEWAYS = 'so the page scrolls sideways';
const REST = 'and nothing shows the rest';

const SAID: Record<Rule, Said> = {
  'page-scrolls-sideways': [
    'Runs off the screen',
    `{s} runs past the edge of the screen, ${SIDEWAYS}.`,
    'Pushes the page sideways',
    `{s} pushes {o} past the edge of the screen, ${SIDEWAYS}.`,
  ],
  'scrolls-both-ways': [
    'Makes the list scroll sideways',
    '{s} does not fit across, so the list scrolls sideways as well as down.',
    'Makes the list scroll sideways',
    '{s} makes the list scroll sideways as well as down.',
  ],
  'out-of-reach': [
    'Cannot be reached',
    '{s} can no longer be reached or pressed.',
    'Pushes a control out of reach',
    '{s} pushes {o} where it cannot be pressed.',
  ],
  'text-cut-off': [
    'Cut off',
    '{s} is cut off, with nothing to say that there is more.',
    'Cuts off what is beside it',
    '{s} pushes {o} out of sight, where it is cut off.',
  ],
  'text-spills-out': [
    'Spills out of its box',
    '{s} runs out of the box around it.',
    'Pushes text out of its box',
    '{s} makes {o} run out of its box.',
  ],
  'lies-over-another': [
    'Covers what is beside it',
    '{s} lies over what is beside it, or is covered by it.',
    'Makes parts cover each other',
    '{s} makes {o} lie over another part.',
  ],
  'unformatted-value': [
    'Shows an unformatted value',
    '{s} shows as text a program left behind, such as NaN or undefined.',
    'Shows an unformatted value',
    '{s} makes {o} show text a program left behind, such as NaN or undefined.',
  ],
  'touches-neighbour': [
    'Touches what is beside it',
    '{s} leaves no space before what is beside it.',
    'Leaves no space between parts',
    '{s} pushes {o} against what is beside it.',
  ],
  squashed: [
    'Squashed out of shape',
    '{s} is squeezed out of shape.',
    'Squashes a picture beside it',
    '{s} squeezes a picture or an avatar beside it out of shape.',
  ],
  'badge-wraps': [
    'Wraps inside its badge',
    '{s} does not fit its badge and breaks onto a second line.',
    'Makes a badge or button wrap',
    '{s} makes {o} wrap onto a second line.',
  ],
  'word-broken': [
    'Broken inside a word',
    '{s} is broken in the middle of a word, because its box is too narrow.',
    'Breaks a word beside it',
    '{s} leaves {o} so narrow that a word is broken in the middle.',
  ],
  'letters-cut': [
    'Letters are cut',
    'The tops or tails of the letters of {s} are cut.',
    'Cuts letters beside it',
    '{s} leaves the letters of {o} cut at the top or bottom.',
  ],
  'cut-no-way-to-read': [
    'Cut off, with no way to read it',
    `{s} is cut short, ${REST}.`,
    'Cuts text beside it short',
    `{s} leaves {o} cut short, ${REST}.`,
  ],
};

/** "the assignee email"; a name that starts with letters such as "API" keeps them. */
const named = (name: string) => `the ${/^[A-Z][A-Z]/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1)}`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** The design's own text, when the field's name is only that text written as a key ("ui.n-1"):
    a reader knows the text, not the key. */
function textNamed(content: ScreenContent, name: string): string | undefined {
  const field = content.fields.find((f) => f.name === name);
  if (!field || field.list !== null) return undefined;
  const demo = String(field.demo ?? '');
  const key = name.split('.').at(-1)?.replace(/^n-/, '') ?? '';
  const written = slug(demo);
  const same =
    written !== '' && (key === written || (key.length >= 12 && written.startsWith(key.replace(/-\d+$/, ''))));
  return same ? demo.slice(0, 40) : undefined;
}

const isNumber = (text: string) => /^[\d.,]+$/.test(text);

export function nameOf(content: ScreenContent, field: string): string {
  const text = textNamed(content, field);
  // A heading of "1" over a value of "999" says nothing.
  if (text !== undefined) return isNumber(text) ? 'Count' : text;
  return plainName(field, content.fields.find((f) => f.name === field)?.list ?? null);
}

/** A label's own words say it better than its key: “New task”, not “new”. */
function ownWords(content: ScreenContent, name: string): string | undefined {
  const field = content.fields.find((f) => f.name === name);
  return field?.copy ? String(field.demo ?? '').slice(0, 40) || undefined : undefined;
}

/** The field as a sentence names it. */
function subjectOf(content: ScreenContent, field: string): string {
  const text = textNamed(content, field) ?? ownWords(content, field);
  if (text === undefined) return named(nameOf(content, field));
  return isNumber(text) ? `the number “${text}”` : `the “${text}” text`;
}

/** Text this long is named by its field: quoted whole it would be the sentence. */
const QUOTED = 24;

/** A broken element of the field's own is said by what a reader sees on it; a long value of a
    field with a name of its own by that name. */
function seenSubject(content: ScreenContent, one: Observed): string {
  const text = one.part?.text;
  if (text === undefined) return subjectOf(content, one.field);
  if (text.length <= QUOTED) return `“${text}”`;
  const designed = textNamed(content, one.field) ?? ownWords(content, one.field);
  return designed === undefined ? subjectOf(content, one.field) : `“${text.slice(0, QUOTED - 1).trimEnd()}…”`;
}

const BOXED = new Set<Rule>(['text-spills-out', 'badge-wraps', 'text-cut-off']);

/** For a text in a box a reader sees: what it does not fit, and what becomes of it. */
function boxed({ rule, part }: Observed): { line: string; sentence: string } | undefined {
  if (!part?.box || !BOXED.has(rule)) return undefined;
  const many = ['one line', 'two lines', 'three lines'][part.lines - 1] ?? `${part.lines} lines`;
  const spills = part.lines > 1 ? `breaks over ${many}` : 'runs out of it';
  const then = rule === 'text-cut-off' ? 'is cut off' : spills;
  return { line: `Does not fit its ${part.box}`, sentence: `{s} does not fit its ${part.box} and ${then}.` };
}

const pieces = new Intl.ListFormat('en', { type: 'conjunction' });

/** A word cut in two is said by its pieces, whatever else the field holds. */
function splitSaid(content: ScreenContent, one: Observed): string | undefined {
  const split = one.rule === 'word-broken' ? one.part?.split : undefined;
  if (!split) return undefined;
  const parts = pieces.format(split.map((p) => `“${p}”`));
  const said = `“${split.join('')}” is split into ${parts}`;
  if (isOwn(content, one.field, one.anchors)) return `${said}, because its box is too narrow.`;
  return `${said}: ${subjectOf(content, one.field)} leaves it too little room.`;
}

/** Whether the broken element is the one that shows the field. */
export const isOwn = (content: ScreenContent, field: string, anchors: readonly Anchor[]) =>
  anchors.length > 0 && depthIn(content, field, anchors[0] as Anchor) <= 1;

function otherName(content: ScreenContent, one: Observed): string {
  const other = fieldOn(content, one.anchors[0], 1);
  return other === undefined || other === one.field ? 'part of the page' : subjectOf(content, other);
}

/** The value on the page: of a row's field, in the row it was put in. */
function valueIn(content: ScreenContent, field: ContentField, one: Told): unknown {
  const fixture = withUses(content.in(one.state), one.uses);
  if (field.list === null) return readPath(fixture, field.name);
  const rows = readPath(fixture, field.list);
  const row = one.uses.find((u) => u.field === field.name)?.row ?? one.row ?? 0;
  const holder: unknown = Array.isArray(rows) ? rows[row] : undefined;
  return isRecord(holder) ? readPath(holder, field.key) : undefined;
}

type Told = Pick<Observed, 'uses' | 'row' | 'state'>;

/** What the page shows of the field: its text, a number, or how many rows. */
export function textOf(content: ScreenContent, field: ContentField, one: Told): string {
  const value = valueIn(content, field, one);
  if (Array.isArray(value)) return `${value.length} ${value.length === 1 ? 'row' : 'rows'}`;
  const text = String(value ?? '');
  return text.length > 400 ? `${text.slice(0, 399)}…` : text;
}

const WHERE: Record<string, string> = {
  text130: 'With text at 130 %',
  text150: 'With text at 150 %',
  text200: 'With text at 200 %',
  rtl: 'Read right to left',
};

/** The line and the sentence of the break itself, before what content does it. */
function saidOf(content: ScreenContent, one: Observed): { message: string; said: string } {
  const own = isOwn(content, one.field, one.anchors);
  const [ownLine, ownWhole, otherLine, otherWhole] = SAID[one.rule];
  const box = own ? boxed(one) : undefined;
  const subject = own ? seenSubject(content, one) : subjectOf(content, one.field);
  const whole = own ? (box?.sentence ?? ownWhole) : otherWhole;
  const said = splitSaid(content, one) ?? whole.replace('{s}', subject).replace('{o}', otherName(content, one));
  return { message: own ? (box?.line ?? ownLine) : otherLine, said };
}

export function wordsFor(content: ScreenContent, one: Observed): { message: string; happens: string } {
  const { message, said } = saidOf(content, one);
  const demo = () => textOf(content, content.fields.find((f) => f.name === one.field) as ContentField, one);
  if (one.value === 'demo') {
    const where = WHERE[partsOfPlace(one.places[0] ?? '').condition ?? ''] ?? 'At this size';
    return { message, happens: `${where}, ${said}` };
  }
  if (one.translated) return { message, happens: `Translated longer, as “${demo().slice(0, 60)}”: ${said}` };
  return { message, happens: capital(said) };
}
