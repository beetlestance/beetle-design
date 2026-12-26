/* A screen's existing signature covers everything shared between drawings. Split
   out only inputs we can prove are private to a state. Never cache the markup. */
import { stateInputs } from './state-inputs.js';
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

const simple = (el: Element, binding: boolean) =>
  plain.has(el.tag) &&
  el.closed &&
  [...el.attrs.keys()].every((k) => (binding && k === 'data-k') || ['class', 'data-id', 'data-when'].includes(k));

// A hidden branch can still affect visible siblings, names or direction.
// Keep structure, attributes and ambiguous dependencies in the shared part.
// Only split private values behind static gates in ordinary markup.
const templateRoot = (el: Element) => !el.parent && el.tag === 'template';
function when(el: Element, clips: boolean) {
  if (clips && el.parent) return;
  const condition = el.attrs.get('data-when') ?? '';
  if (condition.length > 512) return;
  const names = statesNamed(condition);
  return names?.length && names.length <= 32 ? names : undefined;
}

function gate(el: Element, clips: boolean, placed?: string[], binding = false): string[] | undefined {
  let depth = 0;
  const leaf = binding ? el : undefined;
  let names: string[] | undefined;
  for (let at: Element | undefined = el; at; at = at.parent) {
    if (placed && templateRoot(at)) return placed;
    if (!simple(at, at === leaf) || ++depth > 64) return;
    // A parent styled as screen-reader-only can report even hidden descendants.
    names ??= when(at, clips);
  }
  return names;
}

// Follow all placements back to the screen. A cycle, a missing ancestor
// or one unconditional use is enough to keep the component shared.
function placements(markup: Source[], memo: Memo, clips: boolean) {
  const parents = new Map<string, { file: string; el: Element }[]>();
  for (const [file, text] of markup) {
    if (!text) continue;
    for (const el of memo.elements(text)) {
      if (el.tag !== 'bd-use') continue;
      const path = 'components/' + el.attrs.get('name') + '.html';
      const uses = parents.get(path) ?? [];
      uses.push({ file, el });
      parents.set(path, uses);
    }
  }
  const byFile = new Map<string, string[] | undefined>();
  function resolve(path: string, depth: number): string[] | undefined {
    if (depth > 8 || byFile.has(path)) return byFile.get(path);
    byFile.set(path, undefined);
    const all = new Set<string>();
    const uses = parents.get(path);
    if (!uses) return;
    for (const { file, el } of uses) {
      if (!el.parent) return;
      const outer = file.startsWith('screens/') ? undefined : resolve(file, depth + 1);
      const states = gate(el.parent, clips, outer);
      if (!states) return;
      for (const state of states) all.add(state);
      if (all.size > 32) return;
    }

    const found = [...all];
    byFile.set(path, found);
    return found;
  }
  for (const file of parents.keys()) resolve(file, 0);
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
    Parameters<typeof stateInputs>[1],
    Parameters<typeof stateInputs>[2],
  ];
  const screen = markup[0]?.[1];
  if (!Array.isArray(entry?.states) || !screen || /\\\\|\/\*/i.test(JSON.stringify(styles))) return new Map();
  if (
    markup.some(
      ([, html]) =>
        html &&
        /\bdir\s*=|aria-(?:labelledby|describedby|controls|owns|activedescendant|errormessage|details|flowto)|<style[^>]*>[^<]*\\/i.test(
          html,
        ),
    )
  )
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
  const scopes = markup.flatMap(([file, text]) =>
    text ? memo.elements(text).map((el) => ({ el, states: gate(el, clips, uses.get(file), true) })) : [],
  );
  const inputs = stateInputs(scopes, content, styles, (states, input) => {
    const hash = hashOfLooks(JSON.stringify(input));
    for (const id of states) active.get(id)?.push(hash);
  });
  const shared = hashOfLooks(JSON.stringify([design, entry.profiles, parts, inputs]));
  return new Map(
    entry.states.map((state) => [
      state.id,
      hashOfLooks(JSON.stringify(['state-2', shared, state, active.get(state.id)])),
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
