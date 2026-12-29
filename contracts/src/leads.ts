/* Where a press leads draws nothing, so approvals and the Changed list leave it out of a design's
   markup (docs/system/designs.md#where-a-press-leads): `data-go`, `data-move`, their
   `data-attr-` forms, and a property of a use that only those read, however far in. What a style
   can see stays, and what cannot be told stays. Pure: the server and the page share it. */
import { ATTR_PREFIX, isFedProperty, PROP_PREFIX } from './attributes.js';

export interface TagAttribute {
  name: string;
  value: string;
  /** Where its text lies, from the space before it. */
  from: number;
  to: number;
}

/** One start tag that may say where a press leads: a use, or one with such a link or a property. */
export interface Tag {
  tag: string;
  attributes: TagAttribute[];
}

export interface Markup {
  tags: Tag[];
  /** What its `<style>` elements say. */
  styles: string[];
}

const OPEN = /<!--[\s\S]*?(?:-->|$)|<([a-zA-Z][^\s/>]*)/g;
const ATTRIBUTE = /[\s/]*([^\s/>][^\s/>=]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/y;
const CLOSE = /[\s/]*>/y;
/** Elements whose content is text, not markup. */
const TEXT = /^(style|textarea|title)$/;

const unquoted = (value: string) => (/^["']/.test(value) ? value.slice(1, -1) : value);

function attributesAt(text: string, at: number): { attributes: TagAttribute[]; end: number } {
  const attributes: TagAttribute[] = [];
  let end = at;
  for (;;) {
    CLOSE.lastIndex = end;
    if (CLOSE.test(text)) return { attributes, end: CLOSE.lastIndex };
    ATTRIBUTE.lastIndex = end;
    const found = ATTRIBUTE.exec(text);
    if (!found) return { attributes, end: text.length };
    const [all, name = '', value = ''] = found;
    attributes.push({ name: name.toLowerCase(), value: unquoted(value), from: end, to: end + all.length });
    end += all.length;
  }
}

type Link = 'go' | 'move';

const LEADS: Record<string, Link | undefined> = {
  'data-go': 'go',
  'data-move': 'move',
  'data-attr-data-go': 'go',
  'data-attr-data-move': 'move',
};

/* No other tag is ever asked about, and keeping them all would hold many times as much. */
const mayLead = ({ name, value }: TagAttribute) => LEADS[name] !== undefined || value.startsWith(PROP_PREFIX);

/** Every start tag, in order; `content` is what one holds that is read as text. */
function* startTags(text: string): Generator<Tag & { content?: string }> {
  const open = new RegExp(OPEN);
  for (let found = open.exec(text); found; found = open.exec(text)) {
    const tag = found[1]?.toLowerCase();
    if (tag === undefined) continue;
    const { attributes, end } = attributesAt(text, open.lastIndex);
    open.lastIndex = end;
    if (!TEXT.test(tag)) {
      yield { tag, attributes };
      continue;
    }
    const close = new RegExp(`</${tag}[\\s/>]`, 'gi');
    close.lastIndex = end;
    const at = close.exec(text)?.index ?? text.length;
    open.lastIndex = at;
    yield { tag, attributes, content: text.slice(end, at) };
  }
}

export function markupTags(text: string): Markup {
  const out: Markup = { tags: [], styles: [] };
  for (const { tag, attributes, content } of startTags(text)) {
    if (tag === 'bd-use' || attributes.some(mayLead)) out.tags.push({ tag, attributes });
    if (tag === 'style' && content !== undefined) out.styles.push(content);
  }
  return out;
}

/** Elements that draw nothing of their own, so nobody can point at one. Saving gives them no
    `data-id`. */
export const UNPOINTED_TAGS: ReadonlySet<string> = new Set(['style', 'bd-slot', 'bd-part']);

/** Markup without the `data-id`s that saves once gave those elements, so that a file that lost one
    reads as the same. */
export function withoutUnpointedIds(markup: string): string {
  if (!markup.includes('data-id')) return markup;
  let out = '';
  let from = 0;
  for (const { tag, attributes } of startTags(markup)) {
    if (!UNPOINTED_TAGS.has(tag)) continue;
    for (const attribute of attributes) {
      if (attribute.name !== 'data-id') continue;
      out += markup.slice(from, attribute.from);
      from = attribute.to;
    }
  }
  return out + markup.slice(from);
}

/** What an element has to be for one selector to see where it leads; nothing asked: any element. */
interface Needs {
  tag?: string | undefined;
  id?: string | undefined;
  classes: string[];
}

const SELECTS = /\[\s*(?:\*?\|)?data-(?:attr-data-)?(go|move)(?![\w-])/gi;
const SHOWS = /attr\(\s*data-(?:attr-data-)?(go|move)(?![\w-])/gi;

/** One end of the compound selector around `at`: the last character of it in that direction. */
function edge(css: string, at: number, step: 1 | -1): number {
  const [deeper, back] = step === 1 ? ['([', ')]'] : [')]', '(['];
  let depth = 0;
  let i = at;
  for (let next = i + step; next >= 0 && next < css.length; next += step) {
    const c = css.charAt(next);
    if (depth === 0 && (back.includes(c) || /[\s>+~,{};]/.test(c))) break;
    if (deeper.includes(c)) depth += 1;
    else if (back.includes(c)) depth -= 1;
    i = next;
  }
  return i;
}

/** What the compound selector asks of an element, outside its brackets and pseudo-classes. */
function needsOf(compound: string): Needs {
  const needs: Needs = { classes: [] };
  if (compound.includes('\\')) return needs;
  let plain = compound.replace(/\[[^\]]*\]?/g, ' ');
  for (let before = ''; before !== plain;) plain = (before = plain).replace(/\([^()]*\)/g, ' ');
  plain = plain.replace(/::?[\w-]+/g, ' ');
  needs.tag = /^[a-zA-Z][\w-]*/.exec(plain)?.[0].toLowerCase();
  for (const [, mark, name = ''] of plain.matchAll(/([.#])([\w-]+)/g))
    if (mark === '.') needs.classes.push(name);
    else needs.id = name;
  return needs;
}

function selectedBy(css: string): Record<Link, Needs[]> {
  const out: Record<Link, Needs[]> = { go: [], move: [] };
  for (const found of css.matchAll(SELECTS)) {
    const compound = css.slice(edge(css, found.index, -1), edge(css, found.index, 1) + 1);
    out[found[1]?.toLowerCase() as Link].push(needsOf(compound));
  }
  for (const found of css.matchAll(SHOWS)) out[found[1]?.toLowerCase() as Link].push({ classes: [] });
  return out;
}

const valueOf = ({ attributes }: Tag, name: string) => attributes.find((a) => a.name === name)?.value;

function couldBe({ tag, id, classes }: Needs, element: Tag): boolean {
  if (tag !== undefined && tag !== element.tag) return false;
  if (id !== undefined && id !== valueOf(element, 'id')) return false;
  const has = new Set(valueOf(element, 'class')?.split(/\s+/));
  return classes.every((name) => has.has(name));
}

/** A property of a use as its component reads it: `link`, only links and motions; `shown`, also
    something else, or nobody can tell; `unread`, nothing does. */
type Kind = 'link' | 'shown' | 'unread';

/** One place a property is read: a link, something else, or a use it is handed on to. */
type Reading = 'link' | 'shown' | [component: string, property: string];

/** The property of the component a use places that one attribute on the use gives. */
function given(attribute: string): string | undefined {
  if (attribute === 'data-go' || attribute === 'data-move') return attribute;
  if (!attribute.startsWith(ATTR_PREFIX)) return isFedProperty(attribute) ? attribute : undefined;
  const name = attribute.slice(ATTR_PREFIX.length);
  return isFedProperty(name) ? name : undefined;
}

export interface LeadSources {
  /** By name. */
  components: Iterable<readonly [string, string]>;
  screens: Iterable<string>;
  /** Every stylesheet of styles/. */
  css: string;
}

export interface Leads {
  /** A screen's or component's markup without what only says where a press leads. */
  strip(markup: string): string;
  /** Two versions with the same text here treat the same markup the same way. */
  rule: string;
}

/** `tagged` may answer from what it has read before. */
export function leadsOf({ components, screens, css }: LeadSources, tagged = markupTags): Leads {
  const sources = new Map(components);
  const own = [...sources.values(), ...screens].flatMap((text) => (text.includes('<style') ? tagged(text).styles : []));
  const sheets = [css, ...own].join('\n').replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ');
  const styled = selectedBy(sheets);
  const mentioned = new Set([...sheets.matchAll(/data-prop-([\w-]+)/gi)].map((m) => m[1]?.toLowerCase() ?? ''));

  const seen = (element: Tag, link: Link) => styled[link].some((needs) => couldBe(needs, element));

  const readingsOf = (element: Tag, { name, value }: TagAttribute): [string, Reading] | undefined => {
    if (!value.startsWith(PROP_PREFIX)) return undefined;
    const property = value.slice(PROP_PREFIX.length).toLowerCase();
    if (element.tag === 'bd-use') {
      const next = given(name);
      return [property, next === undefined ? 'shown' : [valueOf(element, 'name') ?? '', next]];
    }
    const link = LEADS[name];
    return [property, link && !seen(element, link) ? 'link' : 'shown'];
  };

  const read = new Map<string, Map<string, Reading[]>>();
  const readIn = (component: string) => {
    let found = read.get(component);
    if (found) return found;
    read.set(component, (found = new Map()));
    for (const element of tagged(sources.get(component) ?? '').tags)
      for (const attribute of element.attributes) {
        const [property, reading] = readingsOf(element, attribute) ?? [];
        if (property === undefined || reading === undefined) continue;
        found.set(property, [...(found.get(property) ?? []), reading]);
      }
    return found;
  };

  const kinds = new Map<string, Kind>();
  const kindOf = (component: string, property: string): Kind => {
    const key = `${component} ${property}`;
    const known = kinds.get(key);
    if (known) return known;
    // Held as shown while it is worked out, so that components that place each other end.
    kinds.set(key, 'shown');
    let kind: Kind = 'unread';
    const open = mentioned.has(property) || !sources.has(component);
    for (const reading of open ? (['shown'] as const) : (readIn(component).get(property) ?? [])) {
      const one = typeof reading === 'string' ? reading : kindOf(...reading);
      if (one === 'shown') kind = 'shown';
      else if (one === 'link' && kind === 'unread') kind = 'link';
    }
    kinds.set(key, kind);
    return kind;
  };

  const dropped = (element: Tag, name: string): boolean => {
    if (element.tag !== 'bd-use') {
      const link = LEADS[name];
      return link !== undefined && !seen(element, link);
    }
    const property = given(name);
    if (property === undefined) return false;
    const kind = kindOf(valueOf(element, 'name') ?? '', property);
    // `data-go` on a use draws nothing unless the component reads it for something else.
    return name === 'data-go' || name === 'data-move' ? kind !== 'shown' : kind === 'link';
  };

  const strip = (markup: string): string => {
    let out = '';
    let from = 0;
    for (const element of tagged(markup).tags)
      for (const attribute of element.attributes) {
        if (!dropped(element, attribute.name)) continue;
        out += markup.slice(from, attribute.from);
        from = attribute.to;
      }
    return from === 0 ? markup : out + markup.slice(from);
  };

  return { strip, rule: JSON.stringify([styled, [...mentioned].sort()]) };
}
