/* A screen's existing signature covers everything shared between drawings. Split
   out only inputs we can prove are private to a state. Never cache the markup. */
import { createHash } from 'node:crypto';
import type { DesignStates } from '@beetle-design/contracts';
import { statesNamed } from '@beetle-design/contracts/address';
import type { Element } from '../domain/design-html.js';
import type { Memo } from '../domain/screen-differs.js';
import { boundedCache, entryBytes, megabytes } from './bounded-cache.js';

type Entry = DesignStates['screens'][string];
type Prints = ReadonlyMap<string, string>;
type Source = [string, string | null];

export const hashOfLooks = (looks: string) => createHash('sha256').update(looks).digest('hex').slice(0, 32);

const cache = boundedCache<string, Prints>(megabytes(2), (map, key) => entryBytes(key) + map.size * 320);
const plain = new Set([
  'div',
  'section',
  'aside',
  'p',
  'span',
  'article',
  'strong',
  'em',
  'b',
  'i',
  'small',
  'h1',
  'h2',
  'h3',
]);

const simple = (el: Element) =>
  plain.has(el.tag) && el.closed && [...el.attrs.keys()].every((k) => ['class', 'data-id', 'data-when'].includes(k));

// A hidden branch can still affect visible siblings, names or direction.
// Keep all structure, attributes and non-text dependencies in the shared part.
// Only split literal text behind a static state gate in ordinary screen markup.
function gate(el: Element, clips: boolean, placed?: string[]): string[] | undefined {
  let names: string[] | undefined;
  for (let at: Element | undefined = el; at; at = at.parent) {
    if (placed && !at.parent && at.tag === 'template') return placed;
    if (!simple(at)) return;
    // A parent styled as screen-reader-only can report even hidden descendants.
    if (!clips || !at.parent) names ??= statesNamed(at.attrs.get('data-when') ?? '');
  }
  return names;
}

const direct = (file: string, el: Element, clips: boolean) =>
  file.startsWith('screens/') && el.parent ? gate(el.parent, clips) : undefined;

// Only direct placements whose every use is inside a known state gate.
// An indirect or unconditional placement keeps the entire component shared.
function placements(markup: Source[], memo: Memo, clips: boolean) {
  const byFile = new Map<string, Set<string> | null>();
  for (const [file, text] of markup) {
    if (!text) continue;
    for (const el of memo.elements(text)) {
      if (el.tag !== 'bd-use') continue;
      const path = `components/${el.attrs.get('name')}.html`;
      const known = byFile.get(path);
      if (known === null) continue;
      const states = direct(file, el, clips);
      if (!states?.length) {
        byFile.set(path, null);
        continue;
      }
      const uses = known ?? new Set<string>();
      for (const state of states) uses.add(state);
      byFile.set(path, uses);
    }
  }
  return byFile;
}

interface Context {
  memo: Memo;
  active: Map<string, string[]>;
  clips: boolean;
}

const literal = (el: Element, from: number) => !el.children.length && el.text && el.openEnd >= from;

function split(source: string, { memo, active, clips }: Context, placed?: string[]) {
  if (!placed && !source.includes('data-when')) return [source];
  const pieces: string[] = [];
  let from = 0;
  for (const el of memo.elements(source)) {
    if (!literal(el, from)) continue;
    const states = gate(el, clips, placed);
    if (!states) continue;
    const text = source.slice(el.openEnd, el.closeStart);
    if (text.includes('<')) continue;
    const value = hashOfLooks(text);
    for (const state of states) active.get(state)?.push(value);
    pieces.push(source.slice(from, el.openEnd));
    from = el.closeStart;
  }
  pieces.push(source.slice(from));
  return pieces;
}

function calculate(look: string, memo: Memo): Prints {
  // Do not parse a second copy of an unusually large signature, or one
  // already known to depend on another branch's presence or direction.
  if (look.length > 1024 * 1024 || /:(?:has|dir)\s*\(/i.test(look)) return new Map();
  // The tuple is produced only by madeOf. Its first markup file is the screen.
  const [design, entry, markup, content, styles] = JSON.parse(look) as [
    unknown,
    Entry | null,
    Source[],
    unknown,
    unknown,
  ];
  const screen = markup[0]?.[1];
  if (!Array.isArray(entry?.states) || !screen || /\\\\|\/\*/i.test(JSON.stringify(styles))) return new Map();
  if (markup.some(([, html]) => html && /\bdir\s*=|aria-(?:labelledby|describedby)|<style[^>]*>[^<]*\\/i.test(html)))
    return new Map();
  const active = new Map(entry.states.map((s) => [s.id, [] as string[]]));
  const clips = /overflow|contain\s*:/i.test(look);
  const context = { memo, active, clips };
  const uses = placements(markup, memo, clips);
  const parts = markup.map(([file, text], i) => {
    const names = uses.get(file);
    if (!text || (i !== 0 && !names)) return [file, text];
    return [file, split(text, context, names ? [...names] : undefined)];
  });
  const shared = hashOfLooks(JSON.stringify([design, entry.profiles, parts, content, styles]));
  return new Map(
    entry.states.map((state) => [
      state.id,
      hashOfLooks(JSON.stringify(['state-1', shared, state, active.get(state.id)])),
    ]),
  );
}

export function stateHashes(hash: string, look: () => string, memo: Memo): Prints {
  const found = cache.get(hash);
  if (found) return found;
  const made = calculate(look(), memo);
  cache.set(hash, made);
  return made;
}
