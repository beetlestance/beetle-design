/* Asks for what is already known of the version on screen as soon as it is read, so that a version
   looked at before shows its findings at once and nothing is checked again. */
import { useEffect } from 'react';
import { useReadOnly } from '../../app/account.js';
import { recallBreaks } from './breaking/store.js';
import { planOf, recall } from './checkStore.js';
import { keepHereOnly } from './results.js';
import { combinationsOf } from './useCoverage.js';
import type { Design } from './model.js';

/** Every job there can be, as if each combination loaded. */
export function everyJob(design: Design) {
  const combos = combinationsOf(design);
  const results = new Map(combos.map((c) => [c.key, { ok: true, reason: null, ms: 0 }]));
  return planOf(design, { combos, results, runner: null });
}

export function useKeptForDesign(project: string, design: Design | undefined) {
  const viewer = useReadOnly();
  useEffect(() => keepHereOnly(project, viewer), [project, viewer]);
  useEffect(() => {
    if (!design) return;
    recall(design, everyJob(design));
    recallBreaks(design);
  }, [design]);
}
