import { useEffect, useRef, useState } from 'react';
import { commentLink, LINK_COPIED } from './commentLink.js';
import type { Case, ReviewModel } from './model.js';
import type { ReviewComment } from './reviewState.js';
import type { Commenting } from './useCommenting.js';

/** Copy link on each comment, and a link that opens on one comment (comment links plan). */
export interface CommentLinks {
  /** The comment the link opened, while the link names it and the case has it. */
  target: string | undefined;
  /** The opened comment, until it has taken focus once. */
  focusId: string | undefined;
  onFocused: () => void;
  /** The link names a comment the case does not have; said in the status line. */
  unknown: boolean;
  /** The link to copy by hand, when the clipboard refused it. */
  field: string | undefined;
  clearField: () => void;
  /** `caseId` for a comment of another state than the one on view. */
  copy: (comment: ReviewComment, caseId?: string) => void;
  /** Opens the comments panel on one comment, as its pin does when clicked. */
  show: (id: string) => void;
  /** None of the implementation's is chosen: one of the design's is. */
  unpick: () => void;
}

/** Writes the link to the clipboard; resolves false where the clipboard is missing or refuses. */
async function toClipboard(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false;
  return navigator.clipboard.writeText(text).then(
    () => true,
    () => false,
  );
}

/** Opening a link to a comment: once the review has loaded and the case has the comment, the
    comments panel opens and the comment takes focus, once per link. A link to a comment the case
    does not have opens the case as usual and says so. */
export function useCommentLinks(
  model: ReviewModel,
  work: Commenting,
  item: Case | undefined,
  asked: string | undefined,
  openComments: () => void,
): CommentLinks {
  const [field, setField] = useState<string>();
  const [focusId, setFocusId] = useState<string>();
  // Null once a comment of the design's is chosen instead, whatever the link names.
  const [picked, setPicked] = useState<string | null>();
  const opened = useRef<string>(undefined);
  const known = asked !== undefined && work.ready;
  const found = known && work.entry.comments.some((c) => c.id === asked);
  useEffect(() => {
    if (!found || opened.current === asked) return;
    opened.current = asked;
    openComments();
    setFocusId(asked);
  }, [found, asked, openComments]);
  const { say } = work;
  const copy = (comment: ReviewComment, caseId = item?.id) => {
    if (!caseId) return;
    const link = commentLink(window.location.origin, {
      project: model.project.id,
      revision: model.revision.id,
      caseId,
      shot: model.shotById(comment.shot) ? comment.shot : undefined,
      comment: comment.id,
    });
    setField(undefined);
    void toClipboard(link).then((copied) => (copied ? say(LINK_COPIED) : setField(link)));
  };
  const show = (id: string) => {
    openComments();
    setPicked(id);
    setFocusId(id);
  };
  const pickedHere = typeof picked === 'string' && work.entry.comments.some((c) => c.id === picked);
  const target = pickedHere ? picked : found && picked !== null ? asked : undefined;
  return {
    target,
    focusId: target !== undefined ? focusId : undefined,
    onFocused: () => setFocusId(undefined),
    unknown: known && !found,
    field,
    clearField: () => setField(undefined),
    copy,
    show,
    unpick: () => setPicked(null),
  };
}
