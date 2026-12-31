/* What Checks' Break UI says of all screens together. */
import { useMemo } from 'react';
import { thisBrowser } from '../../../app/browser.js';
import { useDesignReview } from '../reviewData.js';
import type { ReadyWorkspace } from '../workspace.js';
import { isGoing } from '../breaking/findings.js';
import { useBreakResults } from '../breaking/store.js';
import { rowsOf, type Row } from './rowsOf.js';
import type { Sorting } from './sorting.js';

export type { Row };

const NONE: never[] = [];

/** Every screen with content to try, with what is known of it. */
export function useRows({ project, design }: ReadyWorkspace): Row[] {
  const results = useBreakResults(design);
  const { data } = useDesignReview(project);
  return useMemo(() => {
    const sorting: Sorting = { entries: data?.sorted ?? NONE, comments: data?.comments ?? NONE };
    return rowsOf(design, (screen) => results.get(screen.id), sorting);
  }, [design, results, data]);
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "1 of 3 screens done", of those asked for in this run. */
function progressOf(rows: Row[]) {
  const done = rows.filter((r) => r.result.state === 'done' || r.result.state === 'failed').length;
  const of = rows.filter((r) => r.result.state !== 'none' && r.result.state !== 'stopped').length;
  return { done, of };
}

/** "Inbox, 14 of 18 fields · 1 of 3 screens done", and a bar that the fields of the screen at hand
    fill too. */
function goingOf(rows: Row[]) {
  const { done, of } = progressOf(rows);
  const screens = `${done} of ${counted(of, 'screen', 'screens')} done`;
  const at = rows.find((r) => r.result.state === 'running');
  if (!at) return { line: screens, progress: { done, of } };
  const { fields } = at.result;
  const line = `${at.screen.title}, ${at.result.done} of ${counted(fields, 'field', 'fields')} · ${screens}`;
  return { line, progress: { done: done + at.result.done / Math.max(1, fields), of } };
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
    const { line, progress } = goingOf(rows);
    return { going: true, line: one ? 'Breaking this screen' : line, button: 'Stop', progress, said: 'Breaking' };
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
