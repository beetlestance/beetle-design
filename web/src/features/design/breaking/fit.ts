/* Makes a text a given number of characters long (code points, as the schema counts) while it stays
   believable, and says whether a schema's pattern allows it. */

/** Where a text may be shortened or lengthened: an address keeps its domain, a file its extension. */
export type Cut = 'end' | 'email' | 'file';

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

export const lengthOf = (text: string) => [...text].length;

/** The first `n` characters, without splitting an emoji or an accented letter; never ends in a space. */
function head(text: string, n: number, gap: string): string {
  let out = '';
  let used = 0;
  const source = n > lengthOf(text) ? `${text}${gap}`.repeat(Math.ceil(n / (lengthOf(text) + gap.length))) : text;
  for (const { segment } of graphemes.segment(source)) {
    const length = lengthOf(segment);
    if (used + length > n) break;
    out += segment;
    used += length;
  }
  return `${out}${'s'.repeat(n - used)}`.replace(/\s$/, 's');
}

/** An address shortened in its name first, then with a short example domain. */
function address(text: string, n: number): string {
  const [local = '', domain = ''] = text.split('@');
  const short = [domain, 'example.com', 'b.test'].find((d) => n - d.length - 1 >= 6) ?? 'b.test';
  const room = Math.max(1, n - short.length - 1);
  return `${head(local, room, '.').replace(/[.+-]$/, 's')}@${short}`;
}

function fileName(text: string, n: number): string {
  const dot = text.lastIndexOf('.');
  const extension = dot < 0 ? '' : text.slice(dot);
  const room = n - lengthOf(extension);
  return room < 1 ? head(text, n, ' ') : `${head(text.slice(0, dot < 0 ? undefined : dot), room, ' ')}${extension}`;
}

export function sized(text: string, n: number, cut: Cut = 'end'): string {
  if (n <= 0) return '';
  if (lengthOf(text) === n) return text;
  if (cut === 'email') return address(text, n);
  return cut === 'file' ? fileName(text, n) : head(text, n, text.includes(' ') ? ' ' : '');
}

/** A design's pattern is run only when it cannot take long: no repeated group, no back reference,
    a few repetitions at most, on a short text. */
const MOST = { pattern: 200, text: 200, repeats: 3 };

function compiled(pattern: string): RegExp | undefined {
  const repeats = pattern.replace(/\\./g, '').match(/[*+]|\{\d*,\d*\}/g)?.length ?? 0;
  if (pattern.length > MOST.pattern || repeats > MOST.repeats || /\)[*+{]|\\[1-9k]/.test(pattern)) return undefined;
  try {
    return new RegExp(pattern, 'u');
  } catch {
    return undefined;
  }
}

/** False only when the pattern can be checked and the text does not match it. */
export function allowed(pattern: unknown, text: string): boolean {
  if (typeof pattern !== 'string' || lengthOf(text) > MOST.text) return true;
  return compiled(pattern)?.test(text) ?? true;
}
