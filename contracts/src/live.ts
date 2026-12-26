/* What `GET /projects/{p}/events` says, one word to a message (docs/system/services.md#live-updates).
   A change is named by its kind alone, so a message never says more than the reader may fetch:
   `design` (a version, a name, who is editing), `review` (comments, decisions, approvals, sorted
   breaks), `comparisons` (drawings compared, at most about every 15 s) and `directions`. */
export const liveChanges = ['design', 'review', 'comparisons', 'directions'] as const;

export type LiveChange = (typeof liveChanges)[number];

/** `ready` opens a stream; `beat` says it is alive. */
export type LiveMessage = LiveChange | 'ready' | 'beat';

/** How often a quiet stream says `beat`; a reader that hears nothing for twice as long and more
    takes it for dead. */
export const liveBeatMs = 25_000;
