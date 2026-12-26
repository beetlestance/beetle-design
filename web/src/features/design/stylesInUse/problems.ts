/* What Styles in use warns of, once for the design: near twins, a font no token names, and offsets
   that do nothing. Values that are no token and contrast are the other checks' to say. */
import { counted, type Problem } from '../../checks/problems.js';
import { stateName, type Design } from '../model.js';
import type { Idle, InState, InUse, Value } from './inUse.js';
import { twinsOf } from './twins.js';
import { COLOUR_USES, nameOf, uses } from './words.js';

/** The row Checks lists these under; no screen can have the name. */
export const STYLES_ROW = 'bd styles';

export type StyleProblem = Problem & { source: 'style' } & (
    { what: 'twins'; pair: [Value, Value] } | { what: 'state'; states: InState[] }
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

function twinProblem([one, other]: [Value, Value], use: string): StyleProblem {
  return {
    ...base(`twins:${one.key}:${other.value}`),
    what: 'twins',
    pair: [one, other],
    title: `${nameOf(one)} and ${nameOf(other)} are near twins`,
    where: `Two ${use.toLowerCase()} colours · ${uses(one.count + other.count)} in ${counted(statesOf([one, other]), 'state')}`,
    places: [],
  };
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

export function styleProblems(design: Design, { values, idle }: InUse): StyleProblem[] {
  const twins = COLOUR_USES.flatMap(({ kind, title }) =>
    twinsOf(values.filter((v) => v.kind === kind)).map((pair) => twinProblem(pair, title)),
  );
  const fonts = values
    .filter((v) => v.kind === 'family' && v.token === '')
    .map((v) => stateProblem(design, v.key, `${nameOf(v)} is not one of the fonts`, v));
  const offsets = idle.map((i) => stateProblem(design, `idle:${i.properties.join(' ')}`, idleTitle(i), i));
  return [...twins, ...fonts, ...offsets];
}
