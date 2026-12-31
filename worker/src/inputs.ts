import { checkDesignFilesResponse, checkDesignResults } from '@beetle-design/contracts';
import { parseDesign, type Unit } from '../../web/renderer.js';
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

const stamps = new WeakMap<Unit['to']['design'], Map<string, string>>();
function stampEntry({ design, screen }: Screen, profile: string) {
  const names = stamps.get(design) ?? new Map<string, string>();
  stamps.set(design, names);
  const key = JSON.stringify([screen.id, profile]);
  return { names, key };
}

type Screen = Pick<Unit['to'], 'design' | 'screen'>;

export async function identify(session: Session, at: Screen, profile: string) {
  const { names, key } = stampEntry(at, profile);
  if (!names.has(key)) names.set(key, await session.browser.read(at.design, 'stamp', at.screen.id, profile));
  return names.get(key)!;
}

/** The stamp and every state's reason. One driver turn does both reads where it can; a screen of many
    states takes several turns, and others may have the page between them. */
export async function coverage(session: Session, at: Screen, profile: string) {
  const { names, key } = stampEntry(at, profile);
  const reasons: (string | null)[] = [];
  do {
    const known = names.get(key) ?? null;
    const part = await session.exclusive(() =>
      session.browser.read(at.design, 'coverage', at.screen.id, profile, known, reasons.length),
    );
    if (!part.reasons.length && at.screen.states.length) throw new Error('Incomplete coverage');
    names.set(key, part.stamp);
    reasons.push(...part.reasons);
  } while (reasons.length < at.screen.states.length);
  return { stamp: names.get(key)!, reasons };
}
