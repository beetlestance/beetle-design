/* What Break UI says of a screen: the findings, what held up and how far it is. The run (store.ts)
   fills these; the screens only read them. */
import { singular, wordsOf, type Schema } from '@beetle-design/contracts';
import type { DesignSortRequest } from '@beetle-design/contracts';
import type { Anchor, Condition } from '../../../../frame/protocol.js';
import type { Use } from './rounds.js';
import type { SetId } from './sets.js';
import type { Fixture } from './fixture.js';

export type Level = 'broken' | 'ugly' | 'fragile';
export const LEVELS: readonly Level[] = ['broken', 'ugly', 'fragile'];

/** What a screen is looked at under, besides the design's sizes. */
export type ConditionId = '320' | Condition;

/* A place a screen is looked at is named by a string: a viewport's id, '320', or a condition at a
   viewport, "text200@phone". A viewport's id has no "@". */
export const placeUnder = (condition: string, viewport: string) => `${condition}@${viewport}`;

export function partsOfPlace(place: string): { condition?: ConditionId; viewport?: string } {
  if (place === '320') return { condition: '320' };
  const [first = '', viewport] = place.split('@');
  return viewport === undefined ? { viewport: first } : { condition: first as ConditionId, viewport };
}

/** What a finding's page at one place has on it. */
export interface Shown {
  uses: Use[];
  /** The field whose value does it there, in plain words. */
  name: string;
  text: string;
  happens: string;
  from: { size: number; unit: 'character' | 'row' } | undefined;
  fits: number | undefined;
}

export interface Finding {
  /** Names it on its screen, in the link too; the same from run to run. */
  key: string;
  level: Level;
  /** "tasks.assignee.email". */
  field: string;
  /** The field in plain words: "Assignee email". */
  name: string;
  /** The value's id and its text as a reader has it. */
  value: string;
  text: string;
  /** The rule it breaks. A person's stored answer holds for the same field and rule. */
  problem: string;
  /** Every rule the one fault breaks, `problem` among them. */
  rules: string[];
  /** A few words for a line: "Runs off the screen". */
  message: string;
  /** A sentence or two. */
  happens: string;
  /** Where it shows (places as above), the one it breaks at first first. */
  places: string[];
  /** By place: the page seen to show it there. A finding of the schema alone has none. */
  at: Partial<Record<string, Shown>>;
  /** The `lookKey` of every problem that is part of this one: how a drawn page is asked whether
      it shows the finding. None for "no limit", which is not on any page. */
  ids: string[];
  /** The places where the Worst case content shows it too. */
  worst: string[];
  /** What its own page is drawn with where it breaks at the smallest size, over the Demo content. */
  uses: Use[];
  /** The smallest size it breaks from anywhere, for a text or a list. */
  from: { size: number; unit: 'character' | 'row' } | undefined;
  /** The longest that fits. */
  fits: number | undefined;
  cause: string | undefined;
  /** CSS that was tried and works; undefined when there is none. */
  fix: string | undefined;
  /** What to outline, the first one numbered. */
  anchors: Anchor[];
  /** The row of a list it is drawn in; left out, the widest copy is marked. */
  row?: number | undefined;
  /** It counts only for a product that is translated. */
  if?: 'translated';
  /** It breaks only next to other long content. */
  together?: boolean;
  /** The state that shows the field. */
  state: string;
  /** The field's schema: an answer ends when it changes. */
  schema: Schema;
  /** The other fields that break the same way, for which this finding stands too. */
  also?: { field: string; name: string; schema: Schema }[];
  /** The limit that would rule it out, when the schema can say one. */
  limit: DesignSortRequest['limit'];
  /** Told as soon as its field was blamed: its length, places, cause and fix are still to come. Only
      in a run's progress. */
  measuring?: boolean;
}

export interface Held {
  /** The field in plain words, and one line of what was found of it. */
  name: string;
  line: string;
}

export type RunState = 'none' | 'waiting' | 'running' | 'done' | 'stopped' | 'failed';

export interface ScreenResult {
  state: RunState;
  /** Fields the screen shows, and how many are done. */
  fields: number;
  done: number;
  findings: Finding[];
  held: Held[];
  /** One line of what was tried. */
  tried: string;
  /** The places looked at. */
  looked: string[];
  /** By place: what the run put into the Worst case set there. */
  worst: Partial<Record<string, Use[]>>;
  /** Fields the screen never showed, so nothing is known of them. */
  unseen: string[];
  /** Limits in the schema that are not understood. */
  unknown: string[];
  /** Why it could not be done. */
  reason: string | null;
  /** The browser that found it; left out, this one. */
  browser?: string;
}

/** What a finding's page shows: one of the four sets, or a fixture of its own. */
export type FindingPage = { set: SetId } | { fixture: Fixture };

export const isGoing = ({ state }: ScreenResult) => state === 'waiting' || state === 'running';

/** Worst first; else as found. */
export const worstFirst = (findings: readonly Finding[]) =>
  [...findings].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));

/** Words that say little by themselves: what holds them is named too. */
const GENERIC = new Set('title name email id count date due status avatar label text url link type value'.split(' '));

/** "Assignee email" for `tasks.assignee.email`, "Task title" for `tasks.title`. */
export function plainName(field: string, list: string | null): string {
  const key = list === null ? field : field.slice(list.length + 1);
  const parts = key.split('.');
  const last = parts.at(-1) ?? field;
  const before = parts.at(-2) ?? (list === null ? undefined : singular(list.split('.').at(-1) ?? list));
  const words = wordsOf(before !== undefined && GENERIC.has(last.toLowerCase()) ? `${before} ${last}` : last);
  const said = words.join(' ') || field;
  return said.charAt(0).toUpperCase() + said.slice(1);
}
