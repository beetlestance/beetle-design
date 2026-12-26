/* What Checks says of what is not made of a design's components: controls written by hand, rows
   written out one by one and blocks written again. Each is one warning, listed to a sensible
   number, and the rest is counted. */
import { counted, type Problem } from '../checks/problems.js';
import type { HandControl } from './componentControls.js';
import type { FileRef, Spot } from './componentFiles.js';
import type { Found } from './componentRead.js';
import type { Block, Rows } from './componentRepeats.js';
import { titleOf } from './model.js';

/** Stands in Checks' list for what is on no screen; no screen can have the name. */
export const COMPONENTS_ROW = '@components';

/** Warnings of one sort listed, and places of one warning shown. */
const LISTED = 20;
const SHOWN = 12;

export type WrittenProblem = Problem & { source: 'written'; spots: Spot[] };

const nameOf = (file: FileRef) => titleOf('screen' in file ? file.screen : file.component);
const inFile = (file: FileRef) => `${'screen' in file ? 'on' : 'in'} ${nameOf(file)}`;
const rowOf = (file: FileRef) => ('screen' in file ? file.screen : COMPONENTS_ROW);
const under = (file: FileRef) => ('screen' in file ? [nameOf(file)] : ['Components', nameOf(file)]);
const keyOf = (file: FileRef) => ('screen' in file ? file.screen : `${COMPONENTS_ROW}|${file.component}`);

function counts<T>(items: T[], of: (item: T) => string): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const item of items) out.set(of(item), [...(out.get(of(item)) ?? []), item]);
  return [...out].sort((a, b) => b[1].length - a[1].length);
}

interface Said {
  key: string;
  screen: string;
  title: string;
  where: string[];
  spots: Spot[];
}

/** Each place by its element, or its file where there are several files; numbered when alike. */
function placesOf(spots: Spot[]) {
  const several = new Set(spots.map((s) => nameOf(s.file))).size > 1;
  const seen = new Map<string, number>();
  return spots.slice(0, SHOWN).map((spot, at) => {
    const label = several ? nameOf(spot.file) : spot.label;
    const n = (seen.get(label) ?? 0) + 1;
    seen.set(label, n);
    return { key: String(at), label: n > 1 ? `${label} ${n}` : label };
  });
}

function problem({ key, screen, title, where, spots }: Said): WrittenProblem {
  const more = spots.length > SHOWN ? [`first ${SHOWN} places shown`] : [];
  return {
    source: 'written',
    spots,
    key,
    screen,
    severity: 'warning',
    kind: 'Components',
    title,
    where: [...where, ...more].join(' · '),
    places: placesOf(spots),
  };
}

function controls(file: FileRef, written: HandControl[]): WrittenProblem {
  const kinds = counts(written, (w) => w.one);
  const said = counts(written, (w) => `${w.one} ${w.component}`).map(([, of]) => {
    const [{ one, many, component }] = of as [HandControl];
    const use = component === undefined ? 'no component for it yet' : `use ${titleOf(component)}`;
    return `${counted(of.length, one, many)}: ${use}`;
  });
  const [{ one, many }] = kinds[0]?.[1] as [HandControl];
  const what = kinds.length === 1 ? counted(written.length, one, many) : counted(written.length, 'control');
  return problem({
    key: `${keyOf(file)}|controls`,
    screen: rowOf(file),
    title: `${what} written by hand ${inFile(file)}`,
    where: [...under(file), ...said],
    spots: written.map((w) => w.spot),
  });
}

const rows = ({ file, spots }: Rows): WrittenProblem =>
  problem({
    key: `${keyOf(file)}|rows`,
    screen: rowOf(file),
    title: `${counted(spots.length, 'row')} written out one by one ${inFile(file)}`,
    where: [...under(file), 'write the row once and repeat it with data-each'],
    spots,
  });

function blockSaid({ spots, fills, siblings, size }: Block): { title: string; then: string } {
  const [first] = spots as [Spot];
  if (fills !== undefined)
    return {
      // A use filled again and again has no element of its own to name it by.
      title: `${titleOf(fills)} is filled with the same ${first.label.endsWith(' use') ? 'structure' : first.label} ${spots.length} times`,
      then: 'give it named places, such as icon, title, description and action',
    };
  return {
    title: `The same ${size} elements (${first.label}) are written ${spots.length} times`,
    then: siblings ? 'write them once and repeat them with data-each' : 'make them a component',
  };
}

function block(found: Block): WrittenProblem {
  const { spots } = found;
  const files = counts(spots, (s) => keyOf(s.file));
  const screens = new Set(spots.map((s) => rowOf(s.file)));
  const { title, then } = blockSaid(found);
  const named = files.slice(0, 3).map(([, of]) => `${nameOf((of[0] as Spot).file)} ${of.length}`);
  if (files.length > 3) named.push(counted(files.length - 3, 'more file'));
  const [first] = spots as [Spot];
  return problem({
    key: `${COMPONENTS_ROW}|block|${keyOf(first.file)}|${first.id}`,
    screen: screens.size === 1 ? rowOf(first.file) : COMPONENTS_ROW,
    title,
    where: [named.join(', '), then],
    spots,
  });
}

/** The first of a sort, and one line for how many more there are. */
function capped(all: WrittenProblem[], sort: string, more: (n: number) => string): WrittenProblem[] {
  if (all.length <= LISTED) return all;
  const title = more(all.length - LISTED);
  const rest = problem({ key: `${COMPONENTS_ROW}|more|${sort}`, screen: COMPONENTS_ROW, title, where: [], spots: [] });
  return [...all.slice(0, LISTED), { ...rest, where: `Only the ${LISTED} with the most are listed` }];
}

/** Controls on screens first, then in parts; the most first. */
export function writtenProblems(found: Found): WrittenProblem[] {
  const onScreen = ({ file }: { file: FileRef }) => Number('screen' in file);
  const byHand = [...found.controls].sort((a, b) => onScreen(b) - onScreen(a) || b.written.length - a.written.length);
  return [
    ...capped(
      byHand.map(({ file, written }) => controls(file, written)),
      'controls',
      (n) => `${counted(n, 'more file')} with controls written by hand`,
    ),
    ...capped(found.rows.map(rows), 'rows', (n) => `${counted(n, 'more file')} with rows written out one by one`),
    ...capped(found.blocks.map(block), 'blocks', (n) => `${counted(n, 'more block')} written three times or more`),
  ];
}
