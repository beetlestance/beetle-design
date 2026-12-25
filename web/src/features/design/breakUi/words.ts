/* How Break UI's findings and runs are said. */
import type { Design } from '../model.js';
import { plural } from '../findings.js';
import { LEVELS, type Finding, type Level, type ScreenResult } from '../breaking/findings.js';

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

const CONDITIONS: Record<string, string> = { '320': '320 px', text200: 'text at 200\u00a0%', rtl: 'right to left' };

export const placeName = (design: Design, id: string) =>
  design.file.viewports.find((v) => v.id === id)?.label ?? CONDITIONS[id] ?? id;

const list = new Intl.ListFormat('en', { type: 'conjunction' });

/** The design's widths widest first, then the conditions. */
function inOrder({ file }: Design, places: readonly string[]): string[] {
  const widths = [...file.viewports].sort((a, b) => b.width - a.width).map((v) => v.id);
  return [...widths.filter((id) => places.includes(id)), ...places.filter((id) => !widths.includes(id))];
}

/** A finding's line: "All sizes", or where it shows. */
export function placesShort(design: Design, { places }: Finding): string {
  const all = design.file.viewports.every((v) => places.includes(v.id));
  const others = places.filter((id) => !design.file.viewports.some((v) => v.id === id));
  const named = (ids: string[]) => ids.map((id) => placeName(design, id));
  if (all) return others.length > 0 ? list.format(['All sizes', ...named(others)]) : 'All sizes';
  return list.format(named(inOrder(design, places)));
}

export function placesText(design: Design, { places }: Finding): string {
  const text = list.format(inOrder(design, places).map((id) => placeName(design, id)));
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** "31 characters. Up to 30 fit." */
export function fromText({ from, fits }: Finding): string {
  if (!from) return '';
  const size = `${from.size} ${from.unit}${from.size === 1 ? '' : 's'}.`;
  return fits === undefined ? size : `${size} Up to ${fits} fit.`;
}

/** What a finished or stopped run found, in one line. */
export function foundLine({ state, fields, done, findings }: ScreenResult, sorted: number): string {
  const also = sorted > 0 ? `, ${sorted} sorted` : '';
  const found = findings.length === 0 ? 'Nothing broke' : plural(findings.length, 'finding');
  if (state === 'stopped') return `Stopped after ${done} of ${fields} fields. ${found} so far${also}.`;
  const order = findings.length > 1 ? ', worst first' : '';
  return `${found} in ${plural(fields, 'field')}${also}${order}.`;
}

export function runningLine({ state, fields, done, findings }: ScreenResult): string {
  if (state === 'waiting') return 'waiting';
  const broken = findings.filter((f) => f.level === 'broken').length;
  return `breaking, ${done} of ${fields} fields${broken > 0 ? ` · ${broken} broken so far` : ''}`;
}
