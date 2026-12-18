/* A link to one comment (comment links plan): Review's own link for the revision, case and shot,
   plus `comment=<id>`. Pure, so the export's links and Copy link agree on the format. */

/** The link's query parameter naming the comment. */
export const COMMENT_PARAM = 'comment';

/** What Review's status line says after Copy link. */
export const LINK_COPIED = 'Link copied.';

/** What it says when the link names a comment the case does not have. */
export const UNKNOWN_COMMENT = 'That comment is not in this review; it may have been removed.';

/** The longest comment id the review file allows. */
const MAX_ID = 200;

export interface CommentLinkTarget {
  project: string;
  revision: string;
  caseId: string;
  /** Left out when the shot commented on is not in the revision. */
  shot?: string | undefined;
  comment: string;
}

/** The comment's link: `/projects/<p>/review?revision=<r>&case=<c>&shot=<s>&comment=<id>`, each
    value URL-encoded. */
export function commentLink(origin: string, target: CommentLinkTarget): string {
  const query = new URLSearchParams({ revision: target.revision, case: target.caseId });
  if (target.shot) query.set('shot', target.shot);
  query.set(COMMENT_PARAM, target.comment);
  return `${origin}/projects/${encodeURIComponent(target.project)}/review?${query.toString()}`;
}

/** The comment a link asks for, decoded; nothing when it names none. An id longer than any the
    review allows is still asked for, so it is said to be unknown rather than ignored. */
export function linkedComment(params: URLSearchParams): string | undefined {
  const id = params.get(COMMENT_PARAM);
  if (!id) return undefined;
  return id.length > MAX_ID ? id.slice(0, MAX_ID + 1) : id;
}
