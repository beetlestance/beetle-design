import { checkDesignFilesResponse, checkDesignResults } from '@beetle-design/contracts';
import { loadName, parseDesign, type Unit } from '../../web/renderer.js';
import type { Session } from './surface.js';
export function design(value: unknown) {
  const files = checkDesignFilesResponse(value);
  if (!files.ok) throw new Error('Invalid version');
  const result = parseDesign(files.value);
  if (!result.ok) throw new Error('Invalid design');
  return result.design;
}

export function validated(results: unknown) {
  const data = checkDesignResults({ results });
  if (!data.ok) throw new Error('Invalid analysis');
  return data.value;
}

type Screen = Pick<Unit['to'], 'design' | 'screen'>;

/** By design, then by screen and profile. Only Break UI's results are named by a whole screen. */
const stamps = new WeakMap<Unit['to']['design'], Map<string, string>>();

export async function identify(session: Session, { design, screen }: Screen, profile: string) {
  const names = stamps.get(design) ?? new Map<string, string>();
  stamps.set(design, names);
  const key = JSON.stringify([screen.id, profile]);
  const known = names.get(key) ?? (await session.browser.read(design, 'stamp', screen.id, profile));
  names.set(key, known);
  return known;
}

/** Why a state does not load, or null, by the name that is kept under: a save leaves most as they were. */
const loads = new Map<string, string | null>();
const LOADS = 20_000;

export function rememberLoad(name: string, reason: string | null) {
  loads.delete(name);
  loads.set(name, reason);
  if (loads.size > LOADS) loads.delete(loads.keys().next().value!);
}

/** Every state's reason not to load, or null. Many states take several turns, and others may have the
    page between them. */
export async function coverage(session: Session, { design, screen }: Screen, profile: string) {
  const nameOf = (state: Unit['to']['state']) => loadName(design, { screen, state, profile });
  let left = screen.states.filter((state) => !loads.has(nameOf(state)));
  const read = new Map<string, string | null>();
  while (left.length) {
    const ids = left.map(({ id }) => id);
    const part = await session.exclusive(() => session.browser.read(design, 'coverage', screen.id, profile, ids));
    if (!part.length) throw new Error('Incomplete coverage');
    for (const [i, reason] of part.entries()) read.set(nameOf(left[i]!), reason);
    left = left.slice(part.length);
  }
  const reasons = screen.states.map((state) => read.get(nameOf(state)) ?? loads.get(nameOf(state)) ?? null);
  for (const [name, reason] of read) rememberLoad(name, reason);
  return reasons;
}
