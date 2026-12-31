/* What each interaction of a version does, as a person would see it (docs/system/designs.md#approving-interactions):
   where it leads, its other outcomes and its motion's keyframes, duration and easing with their
   tokens resolved. A renamed motion or file, a moved rule or a reformatted one changes nothing of
   it, and neither does the drawing of a screen. Pure. */
import { folderStates, startsPlain } from '@beetle-design/contracts/folders';
import {
  interactionsIn,
  interactionsOf,
  modelOf,
  type Interaction,
  type Model,
} from '@beetle-design/contracts/interactions';
import { tokenValue, type TokenSets } from '@beetle-design/contracts/tokens-css';
import { rulesOf } from './css-rules.js';
import type { Files } from './handoff-parts.js';

type States = { id: string; open: string | null }[];

const parsed = <T>(text: string | undefined, without: T): T => {
  try {
    return text === undefined ? without : (JSON.parse(text) as T);
  } catch {
    return without;
  }
};

/** The screens of a flat design with their states, and its interactions. */
export function interactionModel(flat: Files): { model: Model; move: string | undefined } {
  const listed = parsed<{ screens?: Record<string, { states?: States }> }>(flat.get('states.json'), {});
  const screens = Object.entries(listed.screens ?? {}).map(([id, entry]) => ({
    id,
    states: folderStates(flat, id) ?? entry.states ?? [],
    plain: startsPlain(flat, id),
  }));
  const { move } = parsed<{ move?: string }>(flat.get('design.json'), {});
  return { model: modelOf(interactionsOf(flat), screens), move };
}

const keyframes = /^@(?:-\w+-)?keyframes\s+["']?([^"']+?)["']?$/i;

/** Frames without what says nothing of how they look. */
const plain = (body: string) =>
  body
    .replace(/\s*([{}:;,()])\s*/g, '$1')
    .replace(/;(?=})/g, '')
    .replace(/(^|})from\{/g, '$10%{')
    .replace(/(^|})to\{/g, '$1100%{');

/** By name, the frames a design's styles write: every definition of the name, in an order of their
    own, so that moving one between files changes nothing. */
function framesOf(flat: Files): Map<string, string> {
  const found = new Map<string, string[]>();
  for (const path of [...flat.keys()].filter((p) => p.startsWith('styles/')))
    for (const rule of rulesOf(flat.get(path) ?? '')) {
      const name = keyframes.exec(rule.selector)?.[1];
      if (name === undefined) continue;
      found.set(name, [...(found.get(name) ?? []), `${rule.context}{${plain(rule.body)}}`]);
    }
  return new Map([...found].map(([name, written]) => [name, written.sort().join('')]));
}

/** The token values of each skin. */
function setsOf(flat: Files): Readonly<Record<string, string>>[] {
  const { all = {}, skins = {} } = parsed<Partial<TokenSets>>(flat.get('tokens.json'), {});
  const own = Object.values(skins).map((skin) => ({ ...all, ...skin }));
  return own.length > 0 ? own : [all];
}

/** A value with each `var(--…)` as this skin's tokens have it, else as its fallback says. */
function resolved(value: string, set: Readonly<Record<string, string>>): string {
  const names = new Map(Object.keys(set).map((name) => [`--${name.replaceAll('.', '-')}`, name]));
  return value.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (all, variable, fallback) => {
    const name = names.get(variable as string);
    const found = name === undefined ? undefined : tokenValue(set, name);
    return (found ?? (fallback as string | undefined) ?? all).trim();
  });
}

/** How a move by this motion looks: the page's arriving and leaving frames, the time and the easing,
    as Play draws it (web/frame/transition.ts), in each skin. */
function lookOf(move: string | undefined, frames: Map<string, string>, sets: Readonly<Record<string, string>>[]) {
  if (move === undefined) return [];
  const drawn = [
    frames.get(move) ?? '',
    frames.get(`${move}-out`) ?? '',
    'var(--motion-move, 240ms)',
    'var(--motion-ease, ease)',
  ];
  return [...new Set(sets.map((set) => JSON.stringify(drawn.map((value) => resolved(value, set)))))].sort();
}

/** Every interaction of a version, each with what it does written out. */
export function interactionsDone(flat: Files): Map<string, { interaction: Interaction; does: string }> {
  const { model, move } = interactionModel(flat);
  const frames = framesOf(flat);
  const sets = setsOf(flat);
  const looks = new Map<string | undefined, string[]>();
  const look = (name: string | undefined) => {
    const found = looks.get(name) ?? lookOf(name, frames, sets);
    looks.set(name, found);
    return found;
  };
  return new Map(
    [...interactionsIn(model, move)].map(([name, interaction]) => {
      const goes = interaction.goes.map((g) => JSON.stringify([g.target, g.or, look(g.move)]));
      return [name, { interaction, does: JSON.stringify([...new Set(goes)].sort()) }];
    }),
  );
}
