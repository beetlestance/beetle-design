import { mergeReview } from '../src/domain/review-merge.js';
import { emptyReview, pushTokenAgent, reviewer, versionFromIfMatch, type ReviewComment } from '../src/domain/review.js';

const now = '2026-12-13T10:20:00.000Z';
const comment = (id: string): ReviewComment => ({
  id,
  revision: 'r1',
  shot: 's1',
  sha256: 'a'.repeat(64),
  text: 'Too tight.',
  status: 'open',
});

describe('review merge rules', () => {
  it('refuses more than 50,000 comments in all', () => {
    const comments = Array.from({ length: 50_001 }, (_, i) => comment(`c-${i}`));
    const merged = mergeReview(
      emptyReview('P'),
      { version: 1, product: 'P', cases: { a: { comments } } },
      reviewer,
      now,
    );
    expect(merged).toMatchObject({
      ok: false,
      failure: { message: expect.stringMatching(/50,001 comments; the limit is 50,000/) },
    });
  });

  it('names at most five problems and counts the rest', () => {
    const comments = Array.from({ length: 7 }, (_, i) => comment(`c-${i}`));
    const merged = mergeReview(
      emptyReview('P'),
      { version: 1, product: 'P', cases: { a: { comments } } },
      pushTokenAgent,
      now,
    );
    expect(merged).toMatchObject({
      ok: false,
      failure: { status: 422, message: expect.stringMatching(/And 2 more\.$/) },
    });
  });

  it('refuses a comment id used twice, and treats inherited names as plain case ids', () => {
    const twice = { version: 1 as const, product: 'P', cases: { a: { comments: [comment('c'), comment('c')] } } };
    expect(mergeReview(emptyReview('P'), twice, reviewer, now)).toMatchObject({ ok: false });
    const odd = { version: 1 as const, product: 'P', cases: { constructor: { comments: [comment('c')] } } };
    expect(mergeReview(emptyReview('P'), odd, reviewer, now)).toMatchObject({ ok: true });
  });

  it('reads If-Match values', () => {
    expect(versionFromIfMatch('"v12"')).toBe(12);
    expect(versionFromIfMatch(' "v0" ')).toBe(0);
    for (const bad of ['v1', '"v01"', 'W/"v1"', '*', '"v1", "v2"', undefined])
      expect(versionFromIfMatch(bad)).toBeUndefined();
  });
});
