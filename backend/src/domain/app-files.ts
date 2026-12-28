/* The files an app takes from a version of a design (docs/system/designs.md#the-files-an-app-takes),
   in every format this software has written. Pure. The same design files give the same bytes on every
   release, so a format is never changed: a new one is added beside it. */
import {
  appTokensCss,
  checkDesignFile,
  checkDesignTokens,
  tokenValueProblem,
  type DesignTokens,
} from '@beetle-design/contracts';
import type { DesignProblem, DesignText } from './design.js';

/** The design's files the app's files are written from; a change to none of them changes none. */
export const appSources = ['design.json', 'tokens.json'] as const;

export interface AppSource {
  design: string;
  tokens: string;
}

export type Written = { ok: true; files: DesignText[] } | { ok: false; problems: DesignProblem[] };

function parsed<T>(text: string, check: (v: unknown) => { ok: true; value: T } | { ok: false }): T | undefined {
  try {
    const result = check(JSON.parse(text) as unknown);
    return result.ok ? result.value : undefined;
  } catch {
    return undefined;
  }
}

function unsafeValues({ all, skins }: DesignTokens): DesignProblem[] {
  return Object.entries({ all, ...skins }).flatMap(([set, values]) =>
    Object.entries(values).flatMap(([name, value]) => {
      const problem = tokenValueProblem(value);
      return problem ? [{ path: 'tokens.json', message: `${name} in ${set} ${problem}` }] : [];
    }),
  );
}

type Format = (tokens: DesignTokens, skins: readonly string[]) => DesignText[];

/** By its number; the newest is what is written now. */
export const appFormats: Readonly<Record<number, Format>> = {
  1: (tokens, skins) => [{ path: 'tokens.css', text: appTokensCss(tokens, skins) }],
};
export const appFormat = 1;

/** The app's files of one version in one format; why not, when they cannot be written safely. */
export function appFiles(source: AppSource, format = appFormat): Written {
  const design = parsed(source.design, checkDesignFile);
  const tokens = parsed(source.tokens, checkDesignTokens);
  if (!design || !tokens)
    return { ok: false, problems: [{ path: 'tokens.json', message: 'this version’s files no longer read' }] };
  const problems = unsafeValues(tokens);
  if (problems.length) return { ok: false, problems: problems.slice(0, 20) };
  const skins = design.skins.map(({ id }) => id);
  return { ok: true, files: (appFormats[format] as Format)(tokens, skins) };
}
