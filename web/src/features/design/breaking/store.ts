/* Break UI's run as the screens see it: start and stop it for one screen or all, and read each
   screen's result, which changes as it goes. Step 4 puts its run behind these; until then
   standIn.ts fills them from Try content's engine. */
import { useMemo } from 'react';
import type { Schema } from '@beetle-design/contracts';
import type { Design, ScreenDef } from '../model.js';
import { stopAll, stopTrying, tryContent, useRuns, useTryingEnds } from '../trying/store.js';
import type { Finding, FindingPage, ScreenResult } from './findings.js';
import { valuesOf } from '../trying/values.js';
import { fields, fixtureOf, resultOf } from './standIn.js';

export const startBreak = (design: Design, ...screens: ScreenDef[]) => tryContent(design, ...screens);

/** One screen's, or every screen's of a version. */
export const stopBreak = (version: string, screen?: string) =>
  screen === undefined ? stopAll(version) : stopTrying(version, screen);

/** Every screen's result, by screen id. */
export function useBreakResults(design: Design): ReadonlyMap<string, ScreenResult> {
  const runs = useRuns(design.versionId);
  return useMemo(
    () => new Map(design.screens.map((s) => [s.id, resultOf(design, s, runs.get(s.id))] as const)),
    [design, runs],
  );
}

/** Leaving the design ends its run; going from one of its views to another does not. */
export const useBreakEnds = useTryingEnds;

/** What the page of a finding shows; undefined when this version cannot show it. */
export function pageOf(design: Design, screen: ScreenDef, finding: Finding): FindingPage | undefined {
  const field = fields(design, screen).find((f) => f.name === finding.field);
  const value = field && valuesOf(field).find((v) => v.id === finding.value);
  if (!field || !value) return undefined;
  const fixture = fixtureOf(design, screen, field, { value, size: finding.from?.size });
  return fixture && { fixture };
}

/** The schema of a field a screen shows now: an answer given of another one has ended. */
export const schemaOf = (design: Design, screen: ScreenDef | undefined, field: string): Schema | undefined =>
  screen && fields(design, screen).find((f) => f.name === field)?.schema;
