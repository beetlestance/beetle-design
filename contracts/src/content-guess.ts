/* What kind a content field is, guessed from its name, its schema and its Demo value. `x-kind`
   overrides the guess. Null means the field is left as it is: a switch, a symbol, avatar initials. */
import { isContentKind, type ContentKind } from './content-kinds.js';
import { own, typeOf, type Schema } from './content-schema.js';

export interface Clues {
  /** The dotted name, through a list's rows: "members.full-name". */
  name: string;
  schema: Schema;
  /** The Demo value: the fixture's, else the schema's default. */
  demo: unknown;
  /** A field of a list's rows. */
  inList: boolean;
  /** The last key of every field in the same object or row. */
  siblings: readonly string[];
  /** The Demo texts in the same object or row. */
  near: readonly string[];
}

/** "createdAt" and "created-at" are both ["created", "at"]; "items" ends as "item". */
export function wordsOf(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export const singular = (word: string) =>
  word.length > 3 && !/(ss|us|is)$/.test(word) ? word.replace(/ies$/, 'y').replace(/s$/, '') : word;

const set = (words: string) => new Set(words.split(' '));

/** By a name's last word. The first group that has it wins. */
const LAST: [ContentKind, Set<string>][] = [
  ['email', set('email mail')],
  ['link', set('url uri link href website webpage')],
  ['file-name', set('file filename attachment')],
  ['id', set('id uuid guid sha hash ref reference sku slug checksum digest handle username')],
  ['job-title', set('role job jobtitle position occupation')],
  ['date', set('date time at due deadline since until expire expiry expires when updated created birthday')],
  ['money', set('amount price cost subtotal balance fee salary revenue tax money spend')],
  ['percentage', set('percent pct percentage progress ratio')],
  ['status', set('status state badge stage health')],
  ['count', set('count qty quantity number total size length num')],
  ['message', set('message body description note comment text summary preview hint bio detail excerpt reason caption')],
  ['label', set('label title heading tag category action button cta kind type brand')],
];

const PEOPLE = set(
  'user member person people author owner assignee reviewer customer contact client sender recipient creator employee student teacher patient attendee guest follower by team-member',
);
const THINGS = set(
  'project file folder organisation organization org team workspace product plan skin theme service token screen tag list app company brand design group channel board task invoice document page',
);
const PERSON_NAMES = set('fullname firstname lastname displayname');
const NAME_BEFORE = set(
  'full first last display user person author owner member customer contact client assignee reviewer',
);
const ORDERS = set('invoice order payment bill price cart receipt charge payout transaction');

const EMAIL = /^\S+@\S+$/;
const LINK = /^(https?:\/\/\S+|\/\S*|([a-z0-9-]+\.)+(com|org|net|io|dev|app|co|in|example|test)(\/\S*)?)$/i;
const FILE =
  /\S\.(pdf|png|jpe?g|heic|gif|webp|svg|csv|xlsx?|docx?|pptx?|txt|md|zip|json|mp4|mov|mp3|ts|tsx|js|html|css)$/i;
/** A UUID, an order's number or an IP address. */
const UUID = /^([0-9a-f]{8}-[0-9a-f-]{27}|[A-Z]{2,5}-\d{2,}|#\d+|(\d{1,3}\.){3}\d{1,3})$/i;
const MONEY = /^\s*-?\s*([$€£₹¥]|(USD|EUR|GBP|INR)\s)\s?\d|\d\s?([€£₹]|USD|EUR|GBP|INR)\s*$/;
const PERCENT = /\d\s?%/;
const MONTHS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
const MONTH = `(${MONTHS})[a-z]*`;
const TIME = '(,? (at )?\\d{1,2}:\\d{2})?';
const DATES = [
  '\\d{4}-\\d{2}-\\d{2}([T ][\\d:.+Z-]+)?',
  `\\b\\d{1,2} ${MONTH}\\b( \\d{4})?${TIME}`,
  `\\b${MONTH} \\d{1,2}\\b(, \\d{4})?${TIME}`,
  '\\b\\d+ (minute|hour|day|week|month|year)s? ago\\b',
  `\\b(today|yesterday|tomorrow)\\b${TIME}`,
  '\\bjust now\\b',
];
export const DATE = new RegExp(DATES.join('|'), 'i');
/** A number followed by what it counts: "7 open", "1,284 members". */
const COUNTED = /^\s*\d[\d,.]*\s+\p{L}/u;
const NUMBER = /^\s*-?\d[\d,]*(\.\d+)?\+?\s*$/;
const MEASURE = /^\s*-?\d[\d,.]*\s?(px|ms|s|h|min|KB|MB|GB|TB)\s*$/i;

/** "2.4 GB" is a number with a unit, not a number of things: it has no "one" and no plural. */
export const isMeasure = (demo: unknown) => typeof demo === 'string' && MEASURE.test(demo);

/** What a structured kind's Demo value looks like; a name that says one is not believed against it. */
const FITS: Partial<Record<ContentKind, RegExp>> = {
  email: EMAIL,
  link: /^\S+[./]\S*$/,
  'file-name': FILE,
  id: /^\S+$/,
  money: /\d/,
  percentage: /\d/,
  count: /\d/,
  date: /\d|today|yesterday|tomorrow|now|ago|never|day|week|month/i,
};

/** By the Demo value alone. */
const SHAPES: [ContentKind, (text: string) => boolean][] = [
  ['email', (t) => EMAIL.test(t)],
  ['file-name', (t) => FILE.test(t)],
  ['link', (t) => LINK.test(t)],
  ['id', (t) => UUID.test(t)],
  ['money', (t) => t.length <= 24 && MONEY.test(t)],
  ['percentage', (t) => t.length <= 16 && PERCENT.test(t)],
  // "Today" alone is as likely an interface's own word.
  ['date', (t) => t.length <= 40 && /\d|just now/i.test(t) && DATE.test(t)],
  ['count', (t) => NUMBER.test(t) || (t.length <= 40 && COUNTED.test(t))],
  ['message', (t) => t.length > 48 || (t.length > 30 && /[.!?](\s|$)/.test(t))],
];

const byValue = (text: string): ContentKind => SHAPES.find(([, is]) => is(text.trim()))?.[0] ?? 'label';

const initialsOf = (text: string) =>
  text
    .split(/\s+/)
    .map((w) => [...w][0] ?? '')
    .join('')
    .toUpperCase();

/** A key that was made from its own text ("new-comment": "New comment") says nothing of the kind. */
function madeFromText(key: string, text: string): boolean {
  const slug = wordsOf(key).join('-');
  const own = wordsOf(text).join('-');
  const bare = slug.replace(/-\d$/, '');
  return own !== '' && (slug === own || bare === own || (slug.length >= 12 && own.startsWith(bare)));
}

/** Of a text its key says nothing about: a symbol or initials are kept, and a person's name is told
    by the initials beside it. */
function fromTextAlone(text: string, near: readonly string[]): ContentKind | null {
  const t = text.trim();
  if ([...t].length <= 2 && !NUMBER.test(t)) return null;
  if (/^\p{Lu}[\p{L}'-]+ \p{Lu}[\p{L}'-]+$/u.test(t) && near.includes(initialsOf(t))) return 'person-name';
  return byValue(t);
}

/** "workspace.name" is what a person called something; "settings.name" is a form's label. */
export function isThingName(name: string): boolean {
  const parts = name.split('.');
  return parts.at(-1)?.toLowerCase() === 'name' && wordsOf(parts.at(-2) ?? '').some((w) => THINGS.has(singular(w)));
}

function personOrThing({ name, siblings, demo }: Clues, words: string[]): ContentKind {
  if (words.slice(0, -1).some((w) => NAME_BEFORE.has(w))) return 'person-name';
  const around = name.split('.').slice(0, -1).flatMap(wordsOf).map(singular);
  const nearest = [...words.slice(0, -1).map(singular), ...around.reverse()];
  const owner = nearest.find((w) => PEOPLE.has(w) || THINGS.has(w));
  if (owner === 'file' || (typeof demo === 'string' && FILE.test(demo))) return 'file-name';
  if (owner !== undefined) return PEOPLE.has(owner) ? 'person-name' : 'label';
  const personal = siblings.some((s) => wordsOf(s).some((w) => ['email', 'avatar', 'role', 'initials'].includes(w)));
  return personal ? 'person-name' : 'label';
}

/** The words of a name's last parts, without the numbers that only tell two keys apart. */
function nameWords(name: string): string[] {
  const words = wordsOf(name.split('.').at(-1) ?? '').filter((w) => !/^\d+$/.test(w));
  return words.length > 0 ? words : wordsOf(name);
}

const orderNumber = (name: string, last: string) => /^(number|no)$/.test(last) && ordersAround(name);

const ordersAround = (name: string) => wordsOf(name).some((w) => ORDERS.has(singular(w)));

const peopleWord = (last: string) => PEOPLE.has(last) || PEOPLE.has(singular(last));

/** The group of names a last word is in. A plural of anything else that holds a number is a count
    of it: "replies": 12. */
function byLastWord(last: string, demo: unknown): ContentKind | undefined {
  const one = singular(last);
  const found = LAST.find(([, has]) => has.has(last) || has.has(one))?.[0];
  return typeof demo === 'number' && one !== last && !LAST.some(([, has]) => has.has(last)) ? 'count' : found;
}

function byName(clues: Clues): ContentKind | undefined {
  const words = nameWords(clues.name);
  const last = words.at(-1) ?? '';
  if (PERSON_NAMES.has(words.join(''))) return 'person-name';
  if (singular(last) === 'name') return personOrThing(clues, words);
  if (peopleWord(last)) return 'person-name';
  return orderNumber(clues.name, last) ? 'id' : byLastWord(last, clues.demo);
}

function numberKind(clues: Clues): ContentKind {
  const named = byName(clues);
  if (nameWords(clues.name).at(-1) === 'total' && ordersAround(clues.name)) return 'money';
  const numeric: (ContentKind | undefined)[] = ['money', 'percentage', 'date', 'id', 'status'];
  return numeric.includes(named) ? (named as ContentKind) : 'count';
}

const contradicts = (kind: ContentKind, text: string) => text !== '' && FITS[kind]?.test(text.trim()) === false;

/** "Add a comment" is a button, not a comment. */
const buttonWords = (kind: ContentKind, { inList }: Clues, text: string) =>
  kind === 'message' && !inList && text !== '' && text.length <= 24;

/** A name's kind, when the Demo value does not speak against it. */
function believed(clues: Clues, text: string): ContentKind {
  const named = byName(clues);
  // "3 invoices" under `summary` is a count, whatever the name says.
  if (named === undefined || contradicts(named, text) || (named === 'message' && COUNTED.test(text)))
    return byValue(text);
  if (named === 'count' && ordersAround(clues.name) && MONEY.test(text)) return 'money';
  return buttonWords(named, clues, text) ? 'label' : named;
}

function textKind(clues: Clues): ContentKind | null {
  const text = typeof clues.demo === 'number' ? String(clues.demo) : typeof clues.demo === 'string' ? clues.demo : '';
  if (text.trim() !== '' && !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text)) return null;
  if (madeFromText(clues.name.split('.').at(-1) ?? '', text)) return fromTextAlone(text, clues.near);
  const kind = believed(clues, text);
  return [...text.trim()].length === 1 && kind === 'label' && !/\d/.test(text) ? null : kind;
}

const FORMATS: Record<string, ContentKind> = {
  email: 'email',
  'idn-email': 'email',
  uri: 'link',
  url: 'link',
  date: 'date',
  time: 'date',
  'date-time': 'date',
  uuid: 'id',
};

/** What `x-kind`, the enum or the format say outright. */
function declared(schema: Schema): ContentKind | undefined {
  const named = own(schema, 'x-kind');
  if (isContentKind(named) && named !== 'list') return named;
  if (Array.isArray(own(schema, 'enum'))) return 'status';
  const format = own(schema, 'format');
  return typeof format === 'string' && Object.hasOwn(FORMATS, format) ? FORMATS[format] : undefined;
}

export function guessKind(clues: Clues): ContentKind | null {
  const type = typeOf(clues.schema);
  if (type === 'array') return 'list';
  if (type !== 'string' && type !== 'number' && type !== 'integer') return null;
  return declared(clues.schema) ?? (type === 'string' ? textKind(clues) : numberKind(clues));
}
