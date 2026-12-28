/* What Checks' Break UI says of all screens together. */
import { useMemo } from 'react';
import { thisBrowser } from '../../../app/browser.js';
import type { ScreenDef } from '../model.js';
import { useDesignReview } from '../reviewData.js';
import type { ReadyWorkspace } from '../workspace.js';
import { isGoing, worstFirst, type Finding, type ScreenResult } from '../breaking/findings.js';
import { useBreakResults } from '../breaking/store.js';
import { unsorted, type Sorting } from './sorting.js';

/** A screen's result and the findings not sorted. */
export interface Row {
  screen: ScreenDef;
  result: ScreenResult;
  left: Finding[];
}

const NONE: never[] = [];

/** Every screen with content to try, with what is known of it. */
export function useRows({ project, design }: ReadyWorkspace): Row[] {
  const results = useBreakResults(design);
  const { data } = useDesignReview(project);
  return useMemo(() => {
    const sorting: Sorting = { entries: data?.sorted ?? NONE, comments: data?.comments ?? NONE };
    return design.screens
      .flatMap((screen) => {
        const result = results.get(screen.id);
        return result && result.fields > 0 ? [{ screen, result }] : [];
      })
      .map((r) => ({ ...r, left: unsorted(worstFirst(r.result.findings), r.screen.id, sorting) }));
  }, [design, results, data]);
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "1 of 3 screens done", of those asked for in this run. */
function progressOf(rows: Row[]) {
  const done = rows.filter((r) => r.result.state === 'done' || r.result.state === 'failed').length;
  const of = rows.filter((r) => r.result.state !== 'none' && r.result.state !== 'stopped').length;
  return { done, of };
}

/** The line, its button, and what a screen reader is told: the start and the end, not every step
    between. */
export function runOf(rows: Row[]) {
  if (rows.some((r) => isGoing(r.result))) {
    const progress = progressOf(rows);
    const line = `${progress.done} of ${counted(progress.of, 'screen', 'screens')} done`;
    return { going: true, line, button: 'Stop', progress, said: 'Breaking' };
  }
  const going = false;
  const progress = undefined;
  if (rows.some((r) => r.result.state !== 'none')) {
    const n = rows.reduce((sum, r) => sum + r.left.length, 0);
    const said = `Done: ${n === 0 ? 'nothing broke' : counted(n, 'finding', 'findings')}`;
    const browsers = new Set(rows.flatMap((r) => (r.result.state === 'none' ? [] : [r.result.browser ?? thisBrowser])));
    const tried = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(browsers);
    return { going, line: `Tried in ${tried}`, button: 'Break again', progress, said };
  }
  const line = rows.length > 0 ? 'Try long, missing and odd content' : 'No screen has content to try.';
  const button = `Break all ${counted(rows.length, 'screen', 'screens')}`;
  return { going, line, button, progress, said: '' };
}
