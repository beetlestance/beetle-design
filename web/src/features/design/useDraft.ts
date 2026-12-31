/* The comment being written on what is on the stage (useReviewing.ts). */
import { useRef, useState } from 'react';
import type { Anchor, Hit } from '../../../frame/protocol.js';
import type { Move } from './moves.js';
import { newDesignCommentId } from './reviewData.js';

export interface Draft {
  screen: string;
  /** Undefined until a press on the frame or the element list says which. */
  hit: Hit | undefined;
  /** The move it was started after, while playing: it keeps that. */
  move?: Move | undefined;
}

/** `screen` names what a draft belongs to: a screen's id, or a component's file. */
export function useDraft(
  screen: string,
  { run, inspect }: { run: boolean; inspect?: boolean | undefined },
  direction: string | undefined,
) {
  const [draft, setDraft] = useState<Draft>();
  // A draft belongs to the screen it was started on; Run and Inspect hide it, but for one that was
  // started in Run, after a move.
  const hidden = inspect === true || (run && draft?.move === undefined);
  const current = draft?.screen === screen && !hidden ? draft : undefined;
  const [missed, setMissed] = useState(false);
  // The ids this box has sent under, by what each comment was on.
  const sent = useRef(new Map<string, string>());
  return {
    draft: current,
    missed,
    /** The id to send `hit`'s comment under: the same when it is sent again, so that a try whose
        answer was lost adds no second one; another element, or another variant, is another comment. */
    idFor: (hit: Hit) => {
      const on = JSON.stringify([screen, direction, hit.file, hit.id, hit.row, draft?.move]);
      const id = sent.current.get(on) ?? newDesignCommentId();
      sent.current.set(on, id);
      return id;
    },
    start: (hit?: Hit, move?: Move) => {
      if (!current) sent.current.clear();
      setMissed(false);
      setDraft({ screen, hit, move });
    },
    close: () => {
      sent.current.clear();
      setDraft(undefined);
    },
    pick: (hit: Hit | null) => {
      setMissed(hit === null);
      if (hit) setDraft({ screen, hit, move: draft?.move });
    },
    choose: (anchor: Anchor) => current && setDraft({ ...current, hit: { ...anchor, fx: 0.5, fy: 0.5 } }),
  };
}
