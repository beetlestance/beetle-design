/* The content meant to break a screen, by the kind of a field: realistic values, never random ones,
   worst first. Addresses use example domains only.
   The idea and most of the values are Emil Kowalski's break-ui skill (MIT):
   https://aiforui.dev/skills/break-ui */
import { DATE, type ContentKind } from '@beetle-design/contracts';
import { lengthOf, sized, type Cut } from './fit.js';

export interface Sample {
  /** Names it in a link and in a person's stored answer. */
  id: string;
  label: string;
  text: string;
  cut?: Cut;
}

const s = (id: string, label: string, text: string, cut?: Cut): Sample => ({
  id,
  label,
  text,
  ...(cut ? { cut } : {}),
});

const SCRIPTS = [
  s('accented', 'stacked accents', 'Đặng Thị Ngọc Hân'),
  s('rtl', 'right-to-left text', 'نور الهدى عبد الرحمن'),
  s('chinese', 'Chinese', '王秀英'),
  s('emoji', 'emoji first', '👩🏽‍💻 Priya'),
];

const WORD = 'Benachrichtigungseinstellungen';
const SENTENCE =
  'Please repot the ferns before the first frost and water every tray in the shed until the roots are wet through. ';
const PASTED = SENTENCE.repeat(6).trim();

const NAMES = [
  s('words', 'a long name', 'Aleksandra Wiśniewska-Kowalczyk'),
  s('one', 'one letter', 'J'),
  ...SCRIPTS,
  s('suffix', 'a name with a suffix', 'Christopher Alexander Montgomery III'),
  s('word', 'a long compound surname', 'Konstantin Oberhauser-Wettstein'),
  s('short', 'two letters', 'Jo'),
  s('lower', 'all lower case', 'dana'),
];

const TEXT = [
  s('words', 'long text', 'Finish the quarterly planning review with the whole platform team before Friday'),
  s('word', 'one long word', WORD),
  ...SCRIPTS,
  s('one', 'one letter', 'I'),
];

const SAMPLES: Record<Exclude<ContentKind, 'count' | 'money' | 'percentage' | 'list'>, Sample[]> = {
  'person-name': NAMES,
  email: [
    s('long', 'a long address', 'bartholomew.fitzgerald@northwind-industries-holdings.example.com', 'email'),
    s('short', 'the shortest address', 'a@b.test', 'email'),
    s('plus', 'an address with a plus', 'first.last+billing-notifications@example.com', 'email'),
  ],
  link: [
    s('long', 'a long link', 'https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments'),
    s('short', 'a short link', 'https://a.example'),
  ],
  'file-name': [
    s('words', 'a long file name', 'Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf', 'file'),
    s('word', 'a camera file name', 'IMG_20250914_183022_HDR_portrait_edited_edited.HEIC', 'file'),
    s('short', 'a short file name', 'a.txt', 'file'),
  ],
  id: [s('long', 'a long id', '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f'), s('short', 'a short id', '7')],
  'job-title': [
    s('words', 'a long job title', 'Senior Product Design Engineer, Platform Infrastructure'),
    s('word', 'one long word', 'Datenschutzfolgenabschätzungsbeauftragte'),
    s('short', 'a short title', 'CEO'),
    ...SCRIPTS,
  ],
  label: TEXT,
  message: [
    s('words', 'a pasted paragraph', PASTED),
    s('word', 'a long link in a message', `See https://example.com/workspaces/acme/projects/q3-launch/9f8e7d6c5b4a`),
    s('lines', 'two lines', 'Line one\nLine two'),
    s('markup', 'markup as text', '<b>Bold</b> &amp; **stars**'),
    ...SCRIPTS,
    s('one', 'a very short message', 'OK'),
  ],
  date: [
    s('date', 'a long date', 'Wednesday, 30 September 2026'),
    s('ago', 'long ago', '11 months ago'),
    s('now', 'just now', 'just now'),
    s('numeric', 'a date in numbers', '30/09/26'),
  ],
  status: [
    s('words', 'a long status', 'Invitation expired 12 days ago'),
    s('word', 'one long word', WORD),
    s('short', 'a short status', 'New'),
    ...SCRIPTS,
  ],
};

const FORMATTED: Record<string, Sample[]> = {
  date: [s('date', 'the last day of a year', '2026-12-31'), s('epoch', 'the first day of 1970', '1970-01-01')],
  'date-time': [
    s('date', 'late on the last day of a year', '2026-12-31T23:30:00-08:00'),
    s('epoch', 'the first moment of 1970', '1970-01-01T00:00:00Z'),
  ],
  time: [s('date', 'just before midnight', '23:59:59')],
};

/** German runs long and does not break: what a translation does to an interface's own words. */
const COMPOUNDS = [
  'Löschen',
  'Abmelden',
  'Speichern',
  'Abbrechen',
  'Übersicht',
  'Nachrichten',
  'Weiterleiten',
  'Einstellungen',
  'Berechtigungen',
  'Veröffentlichen',
  'Benachrichtigungen',
  'Datenschutzerklärung',
  'Zugriffsberechtigungen',
  'Sicherheitseinstellungen',
  WORD,
];
const TRANSLATED =
  'Paramètres de confidentialité et de sécurité pour toutes les notifications envoyées par adresse électronique à votre équipe ';

const longestWord = (max: number) => COMPOUNDS.filter((c) => lengthOf(c) <= max).at(-1);

/** One of the words about as long as `target`, by the old text, so that neighbours differ. */
function compoundFor(was: string, target: number, max: number): string | undefined {
  const near = COMPOUNDS.filter((c) => lengthOf(c) >= target && lengthOf(c) <= Math.min(max, target + 4));
  const sum = [...was].reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0);
  return near[sum % near.length] ?? COMPOUNDS.find((c) => lengthOf(c) >= target && lengthOf(c) <= max);
}

/** A text cut where words end, when that keeps at least half of the room. */
function wholeWords(text: string, max: number): string | undefined {
  const at = [...text]
    .slice(0, max + 1)
    .join('')
    .lastIndexOf(' ');
  return at >= max / 2 ? text.slice(0, at).replace(/[\s,;:—-]+$/u, '') : undefined;
}

/** An interface's own words as another language has them: about 40 % longer, as far as `max` lets. */
export function translated(was: string, max: number): string {
  const target = Math.min(max, Math.max(lengthOf(was) + 4, Math.ceil(lengthOf(was) * 1.4)));
  const compound = compoundFor(was, target, max);
  if (compound) return compound;
  if (target < lengthOf(WORD)) return longestWord(max) ?? sized(WORD, max);
  const long = TRANSLATED.repeat(Math.ceil(target / TRANSLATED.length) + 1);
  return long.slice(0, long.lastIndexOf(' ', target));
}

/** Words cut where a word ends, or a long compound swapped for one that fits. */
const words = (sample: Sample, max: number) =>
  wholeWords(sample.text, max) ?? (sample.id === 'word' ? longestWord(max) : undefined) ?? cutText(sample, max);

/** A cut number, date or piece of markup is nonsense: these fit whole or are left out. */
const WHOLE: ReadonlySet<string> = new Set(['count', 'money', 'percentage', 'date']);
const WHOLE_IDS = new Set(['lines', 'markup']);

/** The domain is kept while some of the name is left with it; else the same name at a shorter
    domain, before any letter of it is cut. */
function shortAddress(sample: Sample, max: number): Sample {
  const [local = '', domain = ''] = sample.text.split('@');
  const short = `${local}@example.com`;
  const swap = max - lengthOf(domain) - 1 < 6 && lengthOf(short) <= max;
  return { ...sample, text: swap ? short : cutText(sample, max) };
}

/** A value made to fit `max` characters in a way a person could have written, or undefined. */
export function fitted(sample: Sample, kind: ContentKind, max: number): Sample | undefined {
  if (lengthOf(sample.text) <= max) return sample;
  if (WHOLE.has(kind) || WHOLE_IDS.has(sample.id)) return undefined;
  if (sample.cut === 'email') return shortAddress(sample, max);
  const whole = sample.cut || kind === 'link' || kind === 'id';
  return { ...sample, text: whole ? cutText(sample, max) : words(sample, max) };
}

const SYMBOL = /[$€£₹¥]|\b(USD|EUR|GBP|INR) /;

function money(n: number, demo: string): string {
  const symbol = SYMBOL.exec(demo)?.[0] ?? '$';
  const digits = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}${symbol}${digits}`;
}

const TOKENS: Partial<Record<ContentKind, RegExp>> = {
  count: /\d[\d,.]*/,
  money: /-?\s?([$€£₹¥]|\b(USD|EUR|GBP|INR) )?\s?\d[\d,.]*/,
  percentage: /-?\d[\d,.]*\s?%/,
  date: DATE,
};

/** The new number (or date) in the words around the old one: "7 open" → "1,284 open". */
export function within(kind: ContentKind, demo: string, text: string): string {
  const token = TOKENS[kind];
  return token?.test(demo) ? demo.replace(token, () => text) : text;
}

const NUMBERS: Partial<Record<ContentKind, [number, string][]>> = {
  count: [
    [1284, 'over a thousand'],
    [1000000, 'a million'],
    [0, 'none'],
    [1, 'exactly one'],
  ],
  money: [
    [12345678.9, 'a large amount'],
    [-42.5, 'a negative amount'],
    [0, 'nothing'],
  ],
  percentage: [
    [100, 'all of it'],
    [142, 'over 100 %'],
    [0, 'none of it'],
    [-3, 'below zero'],
  ],
};

export const numbersOf = (kind: ContentKind): [number, string][] => NUMBERS[kind] ?? [];

export function written(kind: ContentKind, n: number, demo: string): string {
  if (kind === 'money') return within(kind, demo, money(n, demo));
  const text = n.toLocaleString('en-US');
  return within(kind, demo, kind === 'percentage' ? `${text}%` : text);
}

const HANDLES = [
  s('long', 'a long handle', '@thisisaverylongusernamethatisallowed'),
  s('short', 'a short handle', '@a'),
];

/** Something a person named, such as a workspace: their words, which no translation changes. */
export const NAMED = s('words', 'a long name', 'Northwind Industries Holdings, Platform Infrastructure');

/** The values of a text field of a kind, before the schema's limits. */
export function samplesOf(kind: ContentKind, format: unknown, demo: string): Sample[] {
  if (typeof format === 'string' && Object.hasOwn(FORMATTED, format)) return FORMATTED[format] as Sample[];
  if (kind === 'count' || kind === 'money' || kind === 'percentage')
    return numbersOf(kind).map(([n, label]) => s(String(n), label, written(kind, n, demo)));
  if (kind === 'list') return [];
  if (kind === 'id' && demo.startsWith('@')) return HANDLES;
  if (kind !== 'date') return SAMPLES[kind];
  return SAMPLES.date.map((v) => ({ ...v, text: within(kind, demo, v.text) }));
}

const PLAIN: Partial<Record<ContentKind, string>> = {
  'person-name': 'Sam Lee',
  email: 'sam@example.com',
  link: 'https://example.com',
  'file-name': 'notes.pdf',
  id: 'A-1024',
  'job-title': 'Designer',
  message: 'See you on Monday.',
  date: '12 March',
  count: '3',
  money: '$40.00',
  percentage: '40%',
  status: 'Active',
};

/** An ordinary value, for a row the Demo content does not have. */
export const plainOf = (kind: ContentKind | null) => (kind && PLAIN[kind]) || 'Sample';

export const cutText = (sample: Sample, n: number) => sized(sample.text, n, sample.cut);
