/* One page of a design review's two growing lists, as a single sequence: the comments that are not
   resolved, oldest first, then the resolved ones, then the decisions by screen and state. The cursor
   names the last item given, so an item that leaves or joins does not shift the next page. */
import type { DesignComment, DesignDecision, DesignReviewResponse } from '@beetle-design/contracts';
import { fail, type Outcome } from './upload.js';

export const reviewPages = { limit: 50, maxLimit: 200 } as const;

/** An item's place: its group, then when and which comment, or which screen and state. */
type Key = readonly [group: 0 | 1 | 2, first: string, second: string];

export interface PageAsked {
  limit: number;
  after: Key | undefined;
}

type Lists = Pick<DesignReviewResponse, 'comments' | 'decisions' | 'total' | 'next'>;

const encode = (key: Key) => Buffer.from(JSON.stringify(key)).toString('base64url');

function decode(cursor: string): Key | undefined {
  try {
    const key: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!Array.isArray(key) || key.length !== 3) return undefined;
    const [group, first, second] = key as unknown[];
    const placed = group === 0 || group === 1 || group === 2;
    return placed && typeof first === 'string' && typeof second === 'string' ? [group, first, second] : undefined;
  } catch {
    return undefined;
  }
}

/** The page a request asks for; none when it names neither a limit nor a cursor. */
export function pageAsked(limit: string | undefined, cursor: string | undefined): Outcome<PageAsked | undefined> {
  if (limit === undefined && cursor === undefined) return { ok: true, value: undefined };
  const most = limit === undefined ? reviewPages.limit : /^[0-9]{1,4}$/.test(limit) ? Number(limit) : 0;
  if (most < 1 || most > reviewPages.maxLimit)
    return fail(400, 'invalid_request', `The limit must be a whole number from 1 to ${reviewPages.maxLimit}.`);
  const after = cursor === undefined ? undefined : decode(cursor);
  if (cursor !== undefined && !after) return fail(400, 'invalid_cursor', 'The cursor is not from a previous page.');
  return { ok: true, value: { limit: most, after } };
}

const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const compare = (a: Key, b: Key) => a[0] - b[0] || order(a[1], b[1]) || order(a[2], b[2]);

interface Entry {
  key: Key;
  comment?: DesignComment;
  decision?: DesignDecision;
}

/** The lists as they are without a page; with one, its items, the size of both lists and the cursor
    of the page after it. */
export function pageOf(comments: DesignComment[], decisions: DesignDecision[], page: PageAsked | undefined): Lists {
  if (!page) return { comments, decisions };
  const entries: Entry[] = [
    ...comments.map((c): Entry => ({ key: [c.status === 'resolved' ? 1 : 0, c.at, c.id], comment: c })),
    ...decisions.map((d): Entry => ({ key: [2, d.screen, d.state ?? ''], decision: d })),
  ].sort((a, b) => compare(a.key, b.key));
  const { limit, after } = page;
  const rest = after ? entries.filter((e) => compare(e.key, after) > 0) : entries;
  const given = rest.slice(0, limit);
  const last = rest.length > limit ? given.at(-1) : undefined;
  return {
    comments: given.flatMap((e) => e.comment ?? []),
    decisions: given.flatMap((e) => e.decision ?? []),
    total: { comments: comments.length, decisions: decisions.length },
    next: last ? encode(last.key) : null,
  };
}
