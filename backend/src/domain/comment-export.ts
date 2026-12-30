/* Comment export (decision 021): which comments may leave the installation, and the one Markdown
   report they become, of screenshots or of a design (design-export.ts). Pure: the same list and
   selection give the same bytes, so the report has no time; each comment names its author as the
   list's people directory does (decision 022). */
import type { CommentExportReport, CommentExportResponse } from '@beetle-design/contracts';
import { plainInline, quotedLines } from './export-text.js';
import type { Status } from './review.js';

export type ExportList = CommentExportResponse;
export type ExportItem = ExportList['current'][number];
export type ExportReport = CommentExportReport;
type Warning = ExportReport['warnings'][number];

/** Only comments waiting for a fix are exported; fixed and resolved ones never are. */
export const exportable = (status: Status): status is ExportItem['status'] =>
  status === 'open' || status === 'reopened';

/** The most comments one report may hold. */
export const maxExported = 1000;

const STATUS: Record<ExportItem['status'], string> = { open: 'Open', reopened: 'Reopened' };

/** How a report of screenshots and one of a design differ. */
export interface ReportSide {
  /** What the heading and the notes call what is under review. */
  noun: 'revision' | 'version' | 'variant';
  /** What makes two comments' versions the same one. */
  same: (revision: ExportItem['revision']) => string;
  /** The heading over a case's comments. */
  heading: (caseId: string) => string;
  link: (item: ExportItem) => string | undefined;
}

/** Where a report's links lead: the installation's origin and the project. */
export interface ExportLinks {
  origin: string;
  project: string;
}

/** Review's own link for the revision, case and shot a comment was made on, opening on the
    comment (`comment=`); none when that revision was removed, and the case without the shot when
    the shot is missing from it. */
export function linkOf(item: ExportItem, links: ExportLinks): string | undefined {
  if (item.removedRevision) return undefined;
  const query = new URLSearchParams({ revision: item.revision.id, case: item.case });
  if (!item.missingCapture && item.shot !== undefined) query.set('shot', item.shot);
  query.set('comment', item.id);
  return `${links.origin}/projects/${encodeURIComponent(links.project)}/review?${query.toString()}`;
}

export const screenshotSide = (links: ExportLinks): ReportSide => ({
  noun: 'revision',
  same: (revision) => revision.id,
  heading: (caseId) => `\`${caseId}\``,
  link: (item) => linkOf(item, links),
});

const where = (item: ExportItem) =>
  item.skin !== null && item.viewport !== null
    ? `${plainInline(item.skin)} · ${plainInline(item.viewport)}`
    : `shot \`${item.shot ?? ''}\``;

/** An actor's display name: from the list's people directory, else the owner. */
export const authorOf = (list: Pick<ExportList, 'people'>, { by }: { by?: string }): string =>
  (by !== undefined && Object.hasOwn(list.people, by) ? list.people[by]?.name : undefined) ?? 'Owner';

const STEP = { fixed: 'Marked fixed', reopened: 'Reopened', replied: 'Reply', resolved: 'Resolved' } as const;

/** What was done with the comment since it was made, oldest first, under its words. */
const historyLines = (item: ExportItem, list: ExportList): string[] =>
  (item.history ?? []).flatMap((step) => [
    `  ${STEP[step.kind]} by ${plainInline(authorOf(list, step))}`,
    '',
    ...(step.text === undefined ? [] : [...quotedLines(step.text), '']),
  ]);

interface ItemContext {
  list: ExportList;
  side: ReportSide;
}

function revisionNote(item: ExportItem, { list, side }: ItemContext): string | undefined {
  if (side.same(item.revision) === side.same(list.revision)) return undefined;
  const label = `${side.noun} ${plainInline(item.revision.label)}`;
  return item.removedRevision ? `${label} (removed)` : label;
}

function itemLines(item: ExportItem, context: ItemContext): string[] {
  const { list, side } = context;
  const link = side.link(item);
  const bits = [
    `**${item.ref}**`,
    STATUS[item.status],
    where(item),
    item.pin && `pin ${item.pin.x}, ${item.pin.y}`,
    `by ${plainInline(authorOf(list, item))}`,
    revisionNote(item, context),
    link && `[Open in Beetle Design](${link})`,
  ].filter((bit): bit is string => typeof bit === 'string');
  const lines = [`- ${bits.join(' · ')}`];
  if (item.removedRevision) lines.push('  No link: the revision this comment was made on was removed.');
  if (item.missingCapture)
    lines.push(
      `  The capture is missing from revision ${plainInline(item.revision.label)}: the link opens the case without it.`,
    );
  return [...lines, '', ...quotedLines(item.text), '', ...historyLines(item, list)];
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function countLine(items: readonly ExportItem[], { list, side }: ItemContext): string {
  const revisions = new Map(items.map((item) => [side.same(item.revision), item.revision.label]));
  const only = revisions.size === 1 && revisions.has(side.same(list.revision));
  const labels = [...revisions.values()].map(plainInline);
  const from = only ? '' : `, from ${side.noun}${revisions.size === 1 ? '' : 's'} ${labels.join(', ')}`;
  return `${plural(items.length, 'comment')}, open and reopened${from}.`;
}

/** The report's Markdown: a heading, the count, then each case (in the list's order) with its comments. */
export function reportMarkdown(list: ExportList, items: readonly ExportItem[], side: ReportSide): string {
  const context = { list, side };
  const lines = [
    `## Design review: ${plainInline(list.project.name)}, ${side.noun} ${plainInline(list.revision.label)}`,
    '',
    countLine(items, context),
    'The links open Beetle Design and need access to it.',
  ];
  let heading: string | undefined;
  for (const item of items) {
    if (item.case !== heading) {
      heading = item.case;
      if (lines.at(-1) !== '') lines.push('');
      lines.push(`### ${side.heading(item.case)}`, '');
    }
    lines.push(...itemLines(item, context));
  }
  while (lines.at(-1) === '') lines.pop();
  return `${lines.join('\n')}\n`;
}

/** Items grouped by a key, in their order, with their references joined. */
function grouped(items: readonly ExportItem[], key: (item: ExportItem) => string): ExportItem[][] {
  const groups = new Map<string, ExportItem[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups.values()];
}

const refs = (items: readonly ExportItem[]) => items.map((item) => item.ref).join(', ');

function removedWarnings(items: readonly ExportItem[]): Warning[] {
  const removed = items.filter((i) => i.removedRevision);
  return grouped(removed, (i) => i.revision.id).map((group) => {
    const one = group.length === 1;
    return {
      tone: 'warn',
      text: `${refs(group)}: the revision ${one ? 'it was' : 'they were'} made on (${group[0]?.revision.label ?? ''}) was removed. ${one ? 'It is' : 'They are'} exported without a link.`,
    };
  });
}

function missingWarnings(items: readonly ExportItem[]): Warning[] {
  const missing = items.filter((i) => i.missingCapture && !i.removedRevision);
  return grouped(missing, (i) => `${i.revision.id}\u0000${i.shot ?? ''}`).map((group) => {
    const links = group.length === 1 ? 'Its link opens' : 'Their links open';
    return {
      tone: 'warn',
      text: `${refs(group)}: capture ${group[0]?.shot ?? ''} is missing from revision ${group[0]?.revision.label ?? ''}. ${links} the case without the capture.`,
    };
  });
}

function plainTextWarnings(items: readonly ExportItem[]): Warning[] {
  const flagged = items.filter((i) => i.plainText);
  if (flagged.length === 0) return [];
  const text =
    flagged.length === 1
      ? 'a mention, link or image in the comment is exported as plain text.'
      : 'mentions, links and images in these comments are exported as plain text.';
  return [{ tone: 'info', text: `${refs(flagged)}: ${text}` }];
}

/** What the report leaves out or changes, said in plain sentences beside the preview. */
export const reportWarnings = (items: readonly ExportItem[]): Warning[] => [
  ...removedWarnings(items),
  ...missingWarnings(items),
  ...plainTextWarnings(items),
];

/** The report of the chosen comments. `ordered` is every item of the list in the review's case
    order, so the report keeps that order whatever order the comments were named in. */
export function exportReport(
  list: ExportList,
  ordered: readonly ExportItem[],
  chosen: ReadonlySet<string>,
  side: ReportSide,
): ExportReport {
  const items = ordered.filter((item) => chosen.has(item.id));
  return {
    markdown: reportMarkdown(list, items, side),
    comments: items.length,
    cases: new Set(items.map((item) => item.case)).size,
    warnings: reportWarnings(items),
  };
}
