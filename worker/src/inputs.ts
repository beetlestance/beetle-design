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
export async function identify(
  session: Session,
  { design, screen }: Pick<Unit['to'], 'design' | 'screen'>,
  profile: string,
) {
  const names = stamps.get(design) ?? new Map<string, string>();
  stamps.set(design, names);
  const key = JSON.stringify([screen.id, profile]);
  if (!names.has(key)) {
    await session.browser.inspect('select', design);
    names.set(key, await session.browser.inspect('stamp', screen.id, profile));
  }
  return names.get(key)!;
}
