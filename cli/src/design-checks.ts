/* What a design's Checks page lists, read from the installation and printed to be read. The list is
   made of what is already kept, so it says what was never checked rather than count it as clean. */
import { setTimeout as pause } from 'node:timers/promises';
import { checkDesignChecksResponse, type DesignChecksResponse } from '@beetle-design/contracts';
import { inDirection, projectOf } from './design-folder.js';
import { Failure } from './failure.js';
import { sendJson } from './http.js';
import type { Settings } from './settings.js';

type Problem = DesignChecksResponse['problems'][number];

/** Screens named on one line; the rest are counted. */
const NAMED = 10;

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

const named = (screens: readonly string[]) =>
  screens.length > NAMED
    ? `${screens.slice(0, NAMED).join(', ')} and ${screens.length - NAMED} more`
    : screens.join(', ');

function totals({ summary, problems, unchecked, dropped }: DesignChecksResponse): string {
  const of = (severity: Problem['severity']) => problems.filter((p) => p.severity === severity).length;
  const broken = of('broken') ? `${of('broken')} broken, ` : '';
  // Only the server knows the severity totals before truncation.
  const counts = `${broken}${count(of('error'), 'error')}, ${count(of('warning'), 'warning')}`;
  const line = dropped ? summary : `${summary}: ${counts}`;
  if (unchecked.states) return `Incomplete, not all states are checked. So far: ${line}`;
  return unchecked.components ? `Incomplete, not all component pages are checked. So far: ${line}` : line;
}

function notes({ dropped, unchecked, untried }: DesignChecksResponse): string[] {
  return [
    ...(unchecked.states
      ? [
          `${count(unchecked.states, 'state')} not checked yet, on ${named(unchecked.screens)}. ` +
            'Opening Checks in a browser finishes them.',
        ]
      : []),
    ...(unchecked.components
      ? [
          `The pages of ${named(unchecked.components)} are not checked yet. ` +
            'Opening Checks in a browser finishes them.',
        ]
      : []),
    ...(untried.length
      ? [`Break UI has not run on ${named(untried)}, so what it would find there is not listed.`]
      : []),
    ...(dropped ? [`${count(dropped, 'more problem')} not listed.`] : []),
  ];
}

const addressOf = ({ file, id, line }: NonNullable<Problem['address']>) =>
  `${file}${line === undefined ? '' : `:${line}`}${id === undefined ? '' : ` ${id}`}`;

const entry = ({ severity, kind, title, where, address }: Problem) =>
  [`${severity}  ${title}`, `  ${kind} · ${where}`, ...(address ? [`  ${addressOf(address)}`] : [])].join('\n');

const readable = (list: DesignChecksResponse) =>
  `${[[totals(list), ...notes(list)].join('\n'), ...list.problems.map(entry)].join('\n\n')}\n`;

const busy = (error: unknown) =>
  error instanceof Failure && (error.answer as { error?: unknown } | undefined)?.error === 'renderer_busy';

/** A renderer busy with other work says so after a while in line; the list is asked for again. */
async function listOf(at: Settings, path: string): Promise<unknown> {
  for (let again = 10; ; again--) {
    try {
      return await sendJson(at, 'GET', path);
    } catch (error) {
      if (!again || !busy(error)) throw error;
      await pause(2000);
    }
  }
}

export async function designChecks(
  at: Settings,
  version: string,
  { direction, json }: { direction?: string | undefined; json: boolean },
) {
  const path = `${projectOf(at)}/versions/${encodeURIComponent(version)}/checks${inDirection(direction)}`;
  const list = checkDesignChecksResponse(await listOf(at, path));
  if (!list.ok) throw new Failure('The installation returned an invalid Checks list. See beetle-design status.');
  return json ? list.value : readable(list.value);
}
