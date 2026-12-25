/* The breaks of one screen as findings: what one fault of one field does is one finding, at its
   worst level, told by the break that says it best. A text or list with no limit, and nothing else
   wrong, is a finding of its own. */
import { anchorKey, RULES, type Rule } from '../../../../frame/protocol.js';
import type { Design } from '../model.js';
import { LEVELS, type Finding } from './findings.js';
import { unlimited } from './limits.js';
import type { Observed } from './observed.js';
import type { Place } from './places.js';
import { isOwn, nameOf, textOf, wordsFor } from './say.js';
import type { ScreenContent } from './screen.js';
import { valuesOf } from './values.js';

/** Rules that one fault gives together: too little room shows as several of the first. */
const FAMILY: Record<Rule, string> = {
  'page-scrolls-sideways': 'room',
  'scrolls-both-ways': 'room',
  'out-of-reach': 'room',
  'text-cut-off': 'room',
  'text-spills-out': 'room',
  'lies-over-another': 'room',
  'touches-neighbour': 'room',
  'unformatted-value': 'format',
  squashed: 'shape',
  'badge-wraps': 'wrap',
  'word-broken': 'wrap',
  'letters-cut': 'letters',
  'cut-no-way-to-read': 'ellipsis',
};

type Kind = 'data' | 'translated' | 'own';
const kindOf = (one: Observed): Kind => (one.value === 'demo' ? 'own' : one.translated ? 'translated' : 'data');

const levelOf = (one: Observed) => (one.translated ? 'fragile' : one.level);
const rankOf = (one: Observed) => LEVELS.indexOf(levelOf(one));

interface Group {
  kind: Kind;
  /** The one that speaks for the others first. */
  members: Observed[];
  /** Ids of breaks left out as adding nothing: the same elements show them on other content. */
  also: string[];
}

const touches = (a: Group, b: Group) => {
  const keys = new Set(a.members.flatMap((m) => m.anchors.map(anchorKey)));
  return b.members.some((m) => m.anchors.some((at) => keys.has(anchorKey(at))));
};

function grouped(content: ScreenContent, observed: readonly Observed[]): Group[] {
  const best = (a: Observed, b: Observed) =>
    rankOf(a) - rankOf(b) ||
    Number(isOwn(content, b.field, b.anchors)) - Number(isOwn(content, a.field, a.anchors)) ||
    RULES.indexOf(a.rule) - RULES.indexOf(b.rule) ||
    (a.from ?? Infinity) - (b.from ?? Infinity) ||
    a.id.localeCompare(b.id);
  const all = new Map<string, Group>();
  for (const one of [...observed].sort(best)) {
    const kind = kindOf(one);
    const key = `${one.field}|${FAMILY[one.rule]}|${kind}`;
    const group = all.get(key) ?? { kind, members: [], also: [] };
    group.members.push(one);
    all.set(key, group);
  }
  // What the data already breaks there, a translation or the design's own content adds nothing to.
  for (const [key, group] of all) {
    if (group.kind === 'data') continue;
    const data = all.get(key.replace(/[^|]+$/, 'data'));
    if (!data || !touches(data, group)) continue;
    data.also.push(...group.members.map((m) => m.id));
    all.delete(key);
  }
  return merged(content, folded(content, all), best);
}

/** What one field's too long value does to other parts, or besides spilling out of its own (a badge
    wraps, a picture is squeezed), is the same fault as the room it takes. */
function folded(content: ScreenContent, groups: Map<string, Group>): Group[] {
  for (const [key, group] of groups) {
    const [first] = group.members as [Observed];
    const family = FAMILY[first.rule];
    if (family !== 'wrap' && family !== 'shape') continue;
    const room = groups.get(`${first.field}|room|${group.kind}`);
    if (!room || (isOwn(content, first.field, first.anchors) && !touches(room, group))) continue;
    room.members.push(...group.members);
    room.also.push(...group.also);
    groups.delete(key);
  }
  return [...groups.values()];
}

/** What two breaks of different fields share when they are one fault: elements alike, or the same
    word cut in the same place, as down a column of dates. */
function sameFault(content: ScreenContent, { id, rule, anchors, part }: Observed): string {
  const class_ = anchors[0] && content.alike.get(anchorKey(anchors[0]));
  if (class_ !== undefined) return `${FAMILY[rule]}|${class_}`;
  return rule === 'word-broken' && part?.split ? `${rule}|${part.split.join('|')}` : id;
}

/** Fields that break elements alike in the same way are one fault of the design. */
function merged(content: ScreenContent, groups: Group[], best: (a: Observed, b: Observed) => number): Group[] {
  const out = new Map<string, Group>();
  for (const group of groups) {
    const [first] = group.members as [Observed];
    const key = sameFault(content, first);
    const known = out.get(key);
    if (!known) out.set(key, group);
    else {
      const members = [...known.members, ...group.members].sort(best);
      out.set(key, { kind: kindOf(members[0] as Observed), members, also: [...known.also, ...group.also] });
    }
  }
  return [...out.values()];
}

/** The break each finding is told by. */
export const representatives = (content: ScreenContent, observed: readonly Observed[]) =>
  grouped(content, observed).map((g) => g.members[0] as Observed);

function sizeOf(content: ScreenContent, one: Observed) {
  const field = content.fields.find((f) => f.name === one.field);
  return field && valuesOf(field).find((v) => v.id === one.value)?.size;
}

function limitFor(content: ScreenContent, one: Observed): Finding['limit'] {
  const size = sizeOf(content, one);
  if (!size || one.from === undefined || one.from <= size.min) return undefined;
  return { name: size.unit === 'row' ? 'maxItems' : 'maxLength', value: one.fits ?? one.from - 1 };
}

/** In the order the screen is looked at, the place it was first seen first. */
function placesOrder(places: readonly Place[], first: string, found: ReadonlySet<string>): string[] {
  const all = places.map((p) => p.id).filter((id) => found.has(id));
  return [first, ...all.filter((id) => id !== first)];
}

/** The row the value was put in to see it break, which is the row its page draws it in. */
const rowOf = (one: Observed) => one.uses.find((u) => u.field === one.field && u.row !== null)?.row ?? one.row;

/** The other parts the fault breaks: in the same way, or in others. */
function alsoSaid(members: readonly Observed[], others: number): string {
  if (others === 0) return '';
  const parts = others === 1 ? '1 other part' : `${others} other parts`;
  if (members.some((m) => m.rule !== members[0]?.rule)) return ` It breaks ${parts} too.`;
  return ` So ${others === 1 ? 'does' : 'do'} ${parts} like it.`;
}

function findingOf(content: ScreenContent, { kind, members, also: left }: Group, places: readonly Place[]): Finding {
  const one = members[0] as Observed;
  const field = content.fields.find((f) => f.name === one.field) as ScreenContent['fields'][number];
  const size = sizeOf(content, one);
  const found = new Set(members.flatMap((m) => m.places));
  const others = new Set(members.map((m) => anchorKey(m.anchors[0] ?? { file: '', id: '' }))).size - 1;
  const { message, happens } = wordsFor(content, one);
  const problem = one.rule;
  const row = rowOf(one);
  return {
    key: `${one.field}~${problem}${kind === 'data' ? '' : `~${kind}`}`,
    level: levelOf(one),
    field: one.field,
    name: nameOf(content, one.field),
    value: one.value,
    text: textOf(content, field, one),
    problem,
    // Those at this level: an answer to a lesser rule does not cover what breaks worse.
    rules: [...new Set(members.filter((m) => levelOf(m) === levelOf(one)).map((m) => m.rule))],
    message,
    happens: `${happens}${alsoSaid(members, others)}`,
    places: placesOrder(places, one.places[0] as string, found),
    ids: [...new Set([...members.map((m) => m.id), ...left])],
    worst: [...new Set(members.flatMap((m) => m.worst))],
    from: one.from === undefined || !size ? undefined : { size: one.from, unit: size.unit },
    fits: one.fits,
    cause: one.cause,
    fix: one.fix,
    anchors: one.anchors,
    ...(row === null ? {} : { row }),
    ...(kind === 'translated' ? { if: 'translated' as const } : {}),
    ...(one.together ? { together: true } : {}),
    uses: one.uses,
    state: one.state,
    schema: field.schema,
    limit: limitFor(content, one),
  };
}

/** Texts and lists that nothing stops from growing, where nothing else was found. */
function noLimits(design: Design, content: ScreenContent, taken: ReadonlySet<string>): Finding[] {
  const widths = design.file.viewports.map((v) => v.id);
  return unlimited(content.fields).flatMap(({ field: name, unit }) => {
    const field = content.fields.find((f) => f.name === name);
    const state = content.states.get(name);
    if (taken.has(name) || !field || !state) return [];
    const anchor = content.at.get(name)?.[0]?.[0];
    return [
      {
        ...{ key: `${name}~no-limit`, level: 'fragile' as const, field: name, name: nameOf(content, name) },
        value: 'unlimited',
        text: textOf(content, field, { uses: [], row: null }),
        ...{ problem: 'no-limit', rules: ['no-limit'] },
        message: 'The schema sets no limit',
        happens: `Nothing in content.schema.json stops ${unit === 'row' ? 'this list' : 'this text'} from growing longer than the page can hold.`,
        ...{ places: widths, ids: [], worst: [], from: undefined, fits: undefined, cause: undefined, fix: undefined },
        ...{ anchors: anchor ? [anchor] : [], uses: [], state: state.id, schema: field.schema, limit: undefined },
      },
    ];
  });
}

export function findingsOf(
  design: Design,
  content: ScreenContent,
  observed: readonly Observed[],
  places: readonly Place[],
): Finding[] {
  const found = grouped(content, observed).map((group) => findingOf(content, group, places));
  return [...found, ...noLimits(design, content, new Set(found.map((f) => f.field)))];
}
