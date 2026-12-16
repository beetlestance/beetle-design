/* Comment text as plain text in Markdown (comment export). A pull request or issue renders
   Markdown, so text a reviewer typed must not become a heading, a link, an image, a mention or a
   reference there: Markdown is escaped, and mentions, URLs and issue numbers become code spans,
   which render literally and notify or link nothing. */

/**
 * What the destination would turn into a link or a notification: URLs (with or without a scheme),
 * mentions (`@name`, `@org/team`), issue numbers (`#123`, `GH-123`). None may contain a backtick,
 * so a code span of one backtick always holds the whole match.
 */
const TOKEN = /(?:https?:\/\/|www\.)[^\s`<>]+|@[A-Za-z0-9][A-Za-z0-9-]*(?:\/[A-Za-z0-9._-]+)?|#\d+|\bGH-\d+\b/gi;

/** Characters that start Markdown or HTML anywhere in a line (CommonMark allows a backslash before each). */
const SPECIAL = /[\\`*_[\]()!<>|~#&$]/g;

/** Characters that start a block only at the start of a line: lists, setext headings, ordered lists. */
const LINE_START = /^(\s*)(?:([-+=])|(\d{1,9})([.)]))/;

/** Control characters other than tab and newline are dropped; line ends become `\n`. */
const CONTROL = /[^\P{Cc}\t\n]/gu;

const escapeRun = (text: string) => text.replace(SPECIAL, '\\$&');

/** Punctuation that ends a sentence after a URL rather than belonging to it. */
const URL_TAIL = /[.,;:!?)\]'"]+$/;

/** The token's own text: a URL stops before the sentence's closing punctuation. */
const tokenOf = (match: string) =>
  /^(?:https?:\/\/|www\.)/i.test(match) ? match.replace(URL_TAIL, '') || match : match;

/** Text with Markdown escaped and tokens in code spans. */
function plainRun(text: string): string {
  let out = '';
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const token = tokenOf(match[0]);
    out += `${escapeRun(text.slice(last, match.index))}\`${token}\``;
    last = match.index + token.length;
  }
  return out + escapeRun(text.slice(last));
}

/** A whole line: also no list item, ordered list or setext underline at its start. */
const plainLine = (text: string): string =>
  plainRun(text).replace(LINE_START, (_all, space: string, mark?: string, digits?: string, dot?: string) =>
    mark ? `${space}\\${mark}` : `${space}${digits ?? ''}\\${dot ?? ''}`,
  );

const normalise = (text: string) => text.replace(/\r\n?/g, '\n').replace(CONTROL, '');

/** A short value (a name or a label) as plain inline Markdown, on one line. */
export const plainInline = (text: string): string => plainRun(normalise(text).replace(/\s+/g, ' ').trim());

/** Comment text as blockquote lines under a list item: every line is quoted, so no line of the
    comment can leave the quote; an empty line stays an empty quoted line. */
export function quotedLines(text: string, indent = '  '): string[] {
  return normalise(text)
    .split('\n')
    .map((line) => line.trimEnd())
    .map((line) => (line === '' ? `${indent}>` : `${indent}> ${plainLine(line)}`));
}

/** Whether the text has something the report keeps as plain text: a URL, mention, issue number or image. */
const MARKUP = new RegExp(`${TOKEN.source}|!\\[|<\\s*img\\b`, 'i');

export const hasMarkup = (text: string): boolean => MARKUP.test(text);
