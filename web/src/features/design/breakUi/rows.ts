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

/** Before the first run. */
function untried(n: number, one: boolean) {
  const button = one ? 'Break this screen' : `Break all ${counted(n, 'screen', 'screens')}`;
  if (n > 0) return { line: 'Try long, missing and odd content', button, said: '' };
  return { line: one ? 'This screen has no content to try.' : 'No screen has content to try.', button, said: '' };
}

/** For the `one` screen chosen, or for all: the line, its button, and what a screen reader is told: the
    start and the end, not every step between. */
export function runOf(rows: Row[], one: boolean) {
  if (rows.some((r) => isGoing(r.result))) {
    const progress = progressOf(rows);
    const done = `${progress.done} of ${counted(progress.of, 'screen', 'screens')} done`;
    return { going: true, line: one ? 'Breaking this screen' : done, button: 'Stop', progress, said: 'Breaking' };
  }
  const over = { going: false, progress: undefined };
  const ran = rows.filter((r) => r.result.state !== 'none');
  if (ran.length === 0) return { ...over, ...untried(rows.length, one) };
  const button = 'Break again';
  const tried = ran.filter((r) => r.result.state !== 'failed');
  if (tried.length === 0) return { ...over, line: 'Nothing was tried', button, said: 'Nothing was tried' };
  const n = rows.reduce((sum, r) => sum + r.left.length, 0);
  const said = `Done: ${n === 0 ? 'nothing broke' : counted(n, 'finding', 'findings')}`;
  const browsers = new Set(tried.map((r) => r.result.browser ?? thisBrowser));
  const names = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(browsers);
  return { ...over, line: `Tried in ${names}`, button, said };
}
