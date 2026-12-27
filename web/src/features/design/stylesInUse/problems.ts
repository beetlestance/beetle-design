/* What Styles in use warns of, once for the design: near twins, a font no token names, and offsets
   that do nothing. Values that are no token and contrast are the other checks' to say. */
import { counted, type Problem } from '../../checks/problems.js';
import { stateName, type Design } from '../model.js';
import type { AllInUse, Idle, InState, Value } from './inUse.js';
import { twinsOf } from './twins.js';
import { COLOUR_USES, nameOf, uses } from './words.js';

/** The row Checks lists these under; no screen can have the name. */
export const STYLES_ROW = 'bd styles';

export type StyleProblem = Problem & { source: 'style' } & (
    | { what: 'twins'; pair: [Value, Value]; theme: string; heading: string; sum: string }
    | { what: 'state'; states: InState[] }
  );

/** States a warning shows a picture of. */
const SHOWN = 12;

const base = (key: string) => ({
  source: 'style' as const,
  key: `${STYLES_ROW}|${key}`,
  screen: STYLES_ROW,
  severity: 'warning' as const,
  kind: 'Consistency',
});

const statesOf = (values: readonly Value[]) => new Set(values.flatMap((v) => v.states.map((s) => s.job.combo))).size;

interface Twins {
  pair: [Value, Value];
  /** Their use, and the theme to show them in with its name, said when there are several. */
  use: string;
  theme: string;
  named: string;
}

function twinProblem(key: string, { pair, use, theme, named }: Twins): StyleProblem {
  const [one, other] = pair;
  const names = `${nameOf(one)} and ${nameOf(other)}`;
  const used = `${uses(one.count + other.count)} in ${counted(statesOf(pair), 'state')}`;
  return {
    ...base(`twins:${key}`),
    what: 'twins',
    pair,
    theme,
    title: `${names} are near twins`,
    where: named ? `${used}, ${named.trim()}` : used,
    heading: `${names} look the same`,
    sum: `Two ${use.toLowerCase()} colours${named}, ${used}`,
    places: [],
  };
}

/** Judged in each theme, and said once for a pair: the first theme and use that has it. */
function twinProblems(themes: AllInUse['themes']): StyleProblem[] {
  const found = new Map<string, StyleProblem>();
  for (const { skin, label, values } of themes) {
    const named = themes.length > 1 ? ` in ${label}` : '';
    for (const { kind, title } of COLOUR_USES)
      for (const pair of twinsOf(values.filter((v) => v.kind === kind))) {
        const key = pair
          .map((v) => v.token || v.value)
          .sort()
          .join(' ');
        if (!found.has(key)) found.set(key, twinProblem(key, { pair, use: title, theme: skin, named }));
      }
  }
  return [...found.values()];
}

const placesOf = (design: Design, states: InState[]) =>
  states.slice(0, SHOWN).map(({ job }) => ({
    key: job.key,
    label: `${design.screens.length > 1 ? `${job.screen.title} · ` : ''}${stateName(job.state.id)}`,
  }));

function stateProblem(design: Design, key: string, title: string, found: { count: number; states: InState[] }) {
  const { count, states } = found;
  const more = states.length > SHOWN ? ` · first ${SHOWN} states shown` : '';
  return {
    ...base(key),
    what: 'state' as const,
    states: states.slice(0, SHOWN),
    title,
    where: `${counted(count, 'element')} in ${counted(states.length, 'state')}${more}`,
    places: placesOf(design, states),
  };
}

function idleTitle({ properties }: Idle): string {
  const names = properties.length === 4 ? ['inset'] : properties;
  const said = new Intl.ListFormat('en-GB').format(names.map((name) => `“${name}”`));
  return `${said} ${names.length > 1 ? 'have' : 'has'} no effect on an element that is not positioned`;
}

export function styleProblems(design: Design, { values, idle, themes }: AllInUse): StyleProblem[] {
  const fonts = values
    .filter((v) => v.kind === 'family' && v.token === '')
    .map((v) => stateProblem(design, v.key, `${nameOf(v)} is not one of the fonts`, v));
  const offsets = idle.map((i) => stateProblem(design, `idle:${i.properties.join(' ')}`, idleTitle(i), i));
  return [...twinProblems(themes), ...fonts, ...offsets];
}
