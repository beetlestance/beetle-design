/* What both sides of comment export make of their comments: history, author names and the list,
   split into those made on the version under review and the others. */
import { historyOf } from '@beetle-design/contracts';
import type { ExportItem, ExportList, ReportSide } from '../domain/comment-export.js';
import { hasMarkup } from '../domain/export-text.js';
import { peopleOf, type Directory } from '../domain/people.js';

export interface SourceDeps {
  /** The stable export reference of a comment id (`BD-` and a fixed-length digest of the id). */
  reference: (commentId: string) => string;
  directory: (actors: Iterable<string>) => Promise<Directory>;
}

/** The list, every item of it in the review's case order, and how its report reads. */
export interface ExportSource {
  list: ExportList;
  ordered: ExportItem[];
  side: ReportSide;
}

type Step = { kind: NonNullable<ExportItem['history']>[number]['kind']; by?: string; text?: string };

/** What was done with the comment since it was made, and whether any of its words are kept plain. */
export function textsOfComment(comment: { text: string }) {
  const history = historyOf<Step>(comment as Parameters<typeof historyOf>[0]).map(({ kind, by, text }) => ({
    kind,
    ...(by !== undefined && { by }),
    ...(text !== undefined && { text }),
  }));
  return {
    ...(history.length > 0 && { history }),
    plainText: [comment.text, ...history.map((step) => step.text ?? '')].some(hasMarkup),
  };
}

/** Cases in the version under review in its order; any other case after them, by key. */
export function caseRank(order: readonly string[]) {
  const rank = new Map(order.map((id, index) => [id, index]));
  return (a: string, b: string) =>
    (rank.get(a) ?? order.length) - (rank.get(b) ?? order.length) || (a < b ? -1 : a > b ? 1 : 0);
}

export async function listOf(
  deps: SourceDeps,
  ordered: readonly ExportItem[],
  asked: Pick<ExportList, 'project' | 'revision' | 'excluded'> & { side: ReportSide },
): Promise<ExportList> {
  const { project, revision, excluded, side } = asked;
  const actors = ordered.flatMap((item) => [item.by, ...(item.history ?? []).flatMap((step) => step.by ?? [])]);
  const viewed = side.same(revision);
  return {
    project,
    revision,
    current: ordered.filter((item) => side.same(item.revision) === viewed),
    earlier: ordered.filter((item) => side.same(item.revision) !== viewed),
    excluded,
    people: peopleOf(actors, await deps.directory(actors)),
  };
}
