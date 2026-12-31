/* How Break UI's findings and runs are said. */
import type { Design } from '../model.js';
import { plural } from '../findings.js';
import {
  LEVELS,
  partsOfPlace,
  placeUnder,
  type ConditionId,
  type Finding,
  type Level,
  type ScreenResult,
} from '../breaking/findings.js';

export const LEVEL_NAMES: Record<Level, string> = { broken: 'Broken', ugly: 'Ugly', fragile: 'Fragile' };

/** The dot's tone: red, amber, grey. */
export const LEVEL_TONE: Record<Level, string> = { broken: 'is-error', ugly: 'is-warn', fragile: 'is-mute' };

export const countsOf = (findings: readonly Finding[]) =>
  LEVELS.map((level) => ({ level, n: findings.filter((f) => f.level === level).length })).filter((c) => c.n > 0);

/** "2 broken, 3 ugly". */
export const countsText = (findings: readonly Finding[]) =>
  countsOf(findings)
    .map((c) => `${c.n} ${LEVEL_NAMES[c.level].toLowerCase()}`)
    .join(', ');

const CONDITIONS: Record<ConditionId, string> = {
  '320': '320 px',
  text130: 'text at 130\u00a0%',
  text150: 'text at 150\u00a0%',
  text200: 'text at 200\u00a0%',
  rtl: 'right to left',
};

type Viewport = Design['file']['viewports'][number];

/** A size's label inside a sentence: "phone", but "iPad" and "XL" as they are. */
const within = (name: string) => (/^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name);

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** One place by name; a condition with its size where the design has more than one. */
export function placeName(design: Design, id: string): string {
  const { condition, viewport } = partsOfPlace(id);
  const size = viewport && (design.file.viewports.find((v) => v.id === viewport)?.label ?? viewport);
  const name = condition && CONDITIONS[condition];
  if (!name) return size ?? id;
  return size && design.file.viewports.length > 1 ? `${name} (${within(size)})` : name;
}

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const widestFirst = ({ file }: Design) => [...file.viewports].sort((a, b) => b.width - a.width);

/** The conditions among these places, each once: alone when it shows at every size, else with the
    sizes it shows at. */
function under(sizes: Viewport[], places: readonly string[]): string[] {
  // A result's places name only the text size it was tried at.
  return (['text130', 'text150', 'text200', 'rtl'] as const).flatMap((condition) => {
    const at = sizes.filter((v) => places.includes(placeUnder(condition, v.id)));
    if (at.length === 0) return [];
    const name = CONDITIONS[condition];
    return at.length === sizes.length ? [name] : [`${name} (${at.map((v) => within(v.label)).join(', ')})`];
  });
}

/** The design's widths widest first, then 320 px and the conditions. */
function said(design: Design, places: readonly string[]): string {
  const sizes = widestFirst(design);
  const plain = sizes.filter((v) => places.includes(v.id)).map((v) => within(v.label));
  const at320 = places.includes('320') ? [CONDITIONS['320']] : [];
  return capital(list.format([...plain, ...at320, ...under(sizes, places)]));
}

/** A finding's line: "All sizes", which takes 320 px in, or where it shows. */
export function placesShort(design: Design, { places }: Finding): string {
  const sizes = widestFirst(design);
  if (!sizes.every((v) => places.includes(v.id))) return said(design, places);
  return list.format(['All sizes', ...under(sizes, places)]);
}

/** "Phone." and, of a finding still being measured, "Phone so far." */
export const placesText = (design: Design, { places, measuring }: Finding) =>
  `${said(design, places)}${measuring ? ' so far' : ''}.`;

/** After a finding's line. */
export const measuringSaid = ({ measuring }: Finding) => (measuring ? ' · still measuring' : '');

/** "31 characters. Up to 30 fit." */
export function fromText({ from, fits, measuring }: Finding): string {
  if (!from || measuring) return '';
  const size = `${from.size} ${from.unit}${from.size === 1 ? '' : 's'}.`;
  return fits === undefined ? size : `${size} Up to ${fits} fit.`;
}

/** What a finished or stopped run found, in one line. */
export function foundLine({ state, fields, done, findings }: ScreenResult, sorted: number): string {
  const also = sorted > 0 ? `, ${sorted} sorted` : '';
  const found = findings.length === 0 ? 'Nothing broke' : plural(findings.length, 'finding');
  if (state === 'stopped') return `Stopped after ${done} of ${fields} fields · ${found.toLowerCase()} so far${also}`;
  const order = findings.length > 1 ? ', worst first' : '';
  return `${found} in ${plural(fields, 'field')}${also}${order}.`;
}

export const runningLine = ({ state, fields, done }: ScreenResult) =>
  state === 'waiting' ? 'waiting' : `breaking, ${done} of ${fields} fields`;

/** Beside the running line; `listed` are the findings on view. */
export function brokenSoFar({ state }: ScreenResult, listed: readonly Finding[]): string {
  const broken = listed.filter((f) => f.level === 'broken').length;
  return state === 'running' && broken > 0 ? ` · ${broken} broken so far` : '';
}
