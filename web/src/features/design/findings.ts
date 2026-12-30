/* Findings as they are read: one line per rule and element of a screen, with the combinations it
   was seen in; a value no token gives, and a motion that ignores "reduce motion", is one line for
   every element that has it. */
import { anchorKey, SEVERITIES, type FrameFinding, type Revealed } from '../../../frame/protocol.js';
import { resultOf, type CheckJob, type Results } from './checkJobs.js';
import { isBoard, kindAt } from './boards.js';
import type { Design, ScreenDef } from './model.js';
import { onPart } from './partName.js';

export interface Finding extends FrameFinding {
  /** Names it on its screen, in the link too. */
  key: string;
  screen: ScreenDef;
  /** Every element that has it, the first one first. */
  anchors: Revealed[];
  seen: CheckJob[];
  /** The first element in words, where the design was read for it. */
  part?: string | undefined;
}

/** What a check says that comes of a component standing alone on its page, or of the page's own
    layout: none of it is so where the component is used. */
const OF_A_PAGE: ReadonlySet<string> = new Set(['Structure', 'Overflow', 'Clipping', 'Overlap']);
const NEEDS_A_PARENT: ReadonlySet<string> = new Set(['aria-required-parent', 'listitem', 'dlitem']);

/** On a component's page a finding is said once for each kind of it. */
function keyOn({ id }: ScreenDef, f: FrameFinding): string {
  const kind = isBoard(id) && f.anchor ? kindAt(f.anchor.id) : undefined;
  return kind === undefined ? keyOf(f) : `${f.rule}@bdk${kind}:${f.message}`;
}

const holds = ({ id }: ScreenDef, f: FrameFinding) =>
  !isBoard(id) || !(OF_A_PAGE.has(f.check) || NEEDS_A_PARENT.has(f.rule));

function keyOf(f: FrameFinding): string {
  if (f.check === 'Token drift' || f.check === 'Reduced motion') return `${f.rule}:${f.found}`;
  // Said of the whole page, so once for a screen.
  if (f.check === 'Structure') return f.rule;
  const at = `${f.rule}@${f.anchor ? anchorKey(f.anchor) : 'page'}`;
  return f.check === 'Formatting' ? `${at}:${f.message}` : at;
}

/** One place for each element; seen on two rows of a list, it is marked on every row. */
function addAnchor(anchors: Revealed[], at: Revealed) {
  const i = anchors.findIndex((a) => anchorKey(a) === anchorKey(at));
  const had = anchors[i];
  if (!had) anchors.push(at);
  else if (had.row !== at.row) anchors[i] = { file: had.file, id: had.id };
}

function add(into: Map<string, Finding>, job: CheckJob, f: FrameFinding) {
  if (!holds(job.screen, f)) return;
  const key = keyOn(job.screen, f);
  const id = `${job.screen.id}|${key}`;
  const seen = into.get(id);
  if (!seen) {
    into.set(id, { ...f, key, screen: job.screen, anchors: f.anchor ? [f.anchor] : [], seen: [job] });
    return;
  }
  // The state that has the most is the one told, and shown first.
  if (f.check === 'Structure') {
    const more = parseInt(f.found, 10) > parseInt(seen.found, 10);
    if (more) Object.assign(seen, { ...f, anchors: f.anchor ? [f.anchor] : [], seen: [job, ...seen.seen] });
    else seen.seen.push(job);
    return;
  }
  if (f.anchor) addAnchor(seen.anchors, f.anchor);
  // How often it repeats is said for the first combination, the one a finding opens.
  if (seen.seen[0] === job) seen.count += f.count;
  if (seen.seen.at(-1) !== job) seen.seen.push(job);
}

/** What the jobs checked so far found, the worst first. */
export function findingsOf(jobs: CheckJob[], results: Results): Finding[] {
  const merged = new Map<string, Finding>();
  for (const job of jobs) for (const f of resultOf(results, job)?.findings ?? []) add(merged, job, f);
  return [...merged.values()].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
}

const list = new Intl.ListFormat('en', { type: 'conjunction' });

/** What is said of a state or one of its pictures. A Structure finding is of the screen's page as it is
    built, and is listed once for the screen. */
export const ofState = (findings: Finding[]) => findings.filter((f) => f.check !== 'Structure');

/** "every viewport", or the ones it was seen in. */
function some(all: readonly { id: string; label: string }[], seen: Set<string>, every: string): string {
  return all.every((x) => seen.has(x.id)) ? every : list.format(all.filter((x) => seen.has(x.id)).map((x) => x.label));
}

export const byColour = (f: Finding) =>
  f.rule === 'color-contrast' || f.check === 'Status tones' || /colour|background/.test(f.rule);

/** Where it was seen, leaving out what a design has only one of. */
export function whereOf({ file }: Design, f: Finding): string {
  const seen = (of: (job: CheckJob) => string) => new Set(f.seen.map(of));
  const profiles = file.profiles.filter((p) => f.screen.profiles.includes(p.id));
  return [
    profiles.length > 1
      ? some(
          profiles,
          seen((j) => j.profile),
          'every profile',
        )
      : '',
    // The layout is checked in one skin, so only a colour's skin says something.
    file.skins.length > 1 && byColour(f)
      ? some(
          file.skins,
          seen((j) => j.skin),
          'every skin',
        )
      : '',
    // Another skin is checked at one viewport, which then says nothing about the others.
    file.viewports.length > 1 && !f.seen.every((j) => j.colourOnly)
      ? some(
          file.viewports,
          seen((j) => j.viewport.id),
          'every viewport',
        )
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "On the Notes card", with how many more elements have it. */
export function elementOf(f: Finding): string {
  const [first, ...more] = f.anchors;
  if (!first) return 'On the page';
  const on = onPart(f.part, first.id);
  return more.length > 0 ? `${on} +${more.length}` : on;
}

export const SEVERITY_TONE = { error: 'is-fail', warning: 'is-warn', notice: 'is-info' } as const;

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** How many findings each page of a state has, by `skin/viewport`. */
export function byPage(jobs: CheckJob[], results: Results): ReadonlyMap<string, number> {
  const pages = new Map<string, CheckJob[]>();
  for (const job of jobs) {
    const page = `${job.skin}/${job.viewport.id}`;
    pages.set(page, [...(pages.get(page) ?? []), job]);
  }
  return new Map([...pages].map(([page, own]) => [page, ofState(findingsOf(own, results)).length]));
}
