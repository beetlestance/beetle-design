/* Approve while comparing with the design: both sides at once, or the one that still needs it. The
   foot says which, and how the other stands. Outside the comparison Approve is the implementation's. */
import { useState, type RefObject } from 'react';
import type { Approving } from '../../../components/ApproveFoot.js';
import { goingOn } from '../../../components/approveNext.js';
import type { Commenting } from '../useCommenting.js';
import type { Case } from '../model.js';
import type { DesignHand } from './DesignTalking.js';

/** How the design's side stands, at the version on view. */
export interface DesignStand {
  /** "v24". */
  label: string;
  approved: boolean;
  /** Why this version takes no approval. */
  why: string | undefined;
  /** Its comments not fixed yet. */
  open: number;
}

export type BothWords = Pick<Approving, 'label' | 'said' | 'why'> & { since?: string; approved: boolean };

interface Asked {
  work: Commenting;
  /** The case on view; none for a state without a screenshot. */
  item: Case | undefined;
  /** Why the implementation takes no approval. */
  why: string | undefined;
  on: boolean;
  stand: DesignStand | undefined;
  hand: RefObject<DesignHand | undefined>;
}

/** Which sides still wait for an approval and can take one. */
const waitingOf = ({ work, why, stand }: Asked) => ({
  implementation: work.status !== 'approved' && why === undefined,
  design: stand !== undefined && !stand.approved && stand.why === undefined,
});

/** The design can take it and the implementation cannot, or has it. */
function designWords(name: string, why: string | undefined): BothWords {
  return { approved: false, label: `Approve ${name}`, said: [why ?? 'The implementation is approved.'] };
}

/** The design has it or cannot take it. */
function implementationWords({ work, stand, why }: Asked, name: string): BothWords {
  if (work.status === 'approved')
    return { approved: true, since: stand?.approved ? `${name} too` : 'implementation only' };
  const said = stand && (stand.approved ? `The ${name} is approved.` : stand.why);
  return { approved: false, why, label: 'Approve implementation', said: said === undefined ? undefined : [said] };
}

/** What the foot says: what Approve covers, and how the other side stands. */
function wordsOf(asked: Asked): BothWords {
  const { implementation, design } = waitingOf(asked);
  const name = `design ${asked.stand?.label ?? ''}`.trimEnd();
  if (implementation && design) return { approved: false, label: 'Approve both' };
  return design ? designWords(name, asked.why) : implementationWords(asked, name);
}

/** Review's `work` with Approve and Undo acting on both sides, and the foot's words for it. */
export function useApproveBoth(asked: Asked) {
  const { work, item, on, stand, hand } = asked;
  const [asking, setAsking] = useState<string>();
  const [busy, setBusy] = useState(false);
  if (!on || item === undefined || work.readOnly) return { ...work, asked: work.open, both: undefined, busy: false };

  const waiting = waitingOf(asked);
  const open = (waiting.implementation ? work.open : 0) + (waiting.design ? (stand?.open ?? 0) : 0);

  /** The design first: when it is refused, nothing is approved and the view stays. */
  const save = async (goOn: () => void) => {
    setBusy(true);
    const ok = !waiting.design || (await hand.current?.approve()) === true;
    setBusy(false);
    if (!ok) return;
    if (waiting.implementation) work.approve(true, goOn);
    else goOn();
  };
  const approve = (confirmed = false) => {
    if (busy || !work.ready || work.saver.saving) return;
    // Nothing waits: the press says why, or goes on, as it does outside the comparison.
    if (!waiting.implementation && !waiting.design) return work.approve(confirmed);
    if (open > 0 && !confirmed) return setAsking(item.id);
    setAsking(undefined);
    void save(goingOn());
  };
  const undo = () => {
    if (stand?.approved && stand.why === undefined) hand.current?.undo();
    work.undo();
  };
  return {
    ...work,
    /** The open comments Approve asks about, of the sides it covers. */
    asked: open,
    confirming: asking === item.id,
    approve,
    undo,
    cancelApprove: () => setAsking(undefined),
    both: wordsOf(asked),
    busy,
  };
}

export type ApprovingWork = ReturnType<typeof useApproveBoth>;
