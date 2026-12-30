/* What a design's Checks page lists, read from the installation and printed to be read. The list is
   made of what is already kept, so it says what was never checked rather than count it as clean. */
import type { DesignChecksResponse } from '@beetle-design/contracts';
import { inDirection, projectOf } from './design-folder.js';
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

function totals({ summary, problems, unchecked }: DesignChecksResponse): string {
  const of = (severity: Problem['severity']) => problems.filter((p) => p.severity === severity).length;
  const broken = of('broken') ? `${of('broken')} broken, ` : '';
  const line = `${summary}: ${broken}${count(of('error'), 'error')}, ${count(of('warning'), 'warning')}`;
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

export async function designChecks(
  at: Settings,
  version: string,
  { direction, json }: { direction?: string | undefined; json: boolean },
) {
  const path = `${projectOf(at)}/versions/${encodeURIComponent(version)}/checks${inDirection(direction)}`;
  const list = await sendJson<DesignChecksResponse>(at, 'GET', path);
  return json ? list : readable(list);
}
