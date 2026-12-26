/* What the two result stores share. */

/** A comparison's body when the two drawings differ: once kept, it is not replaced. */
export const differsBody = '{"same":false}';

/** A read is noted again only after a day, so that reading does not write every time. */
export const dayBefore = (now: Date): string => new Date(now.getTime() - 86_400_000).toISOString();
