import { mergeReview } from '../src/domain/review-merge.js';
import { namedRevisions, shotsByCase, type Anchors } from '../src/domain/review-anchors.js';
import { upgradeLegacy } from '../src/domain/review-legacy.js';
import { emptyReview, pushTokenAgent, reviewer, versionFromIfMatch, type ReviewComment } from '../src/domain/review.js';

const now = '2026-12-13T10:20:00.000Z';
const r1 = '1'.repeat(32);
const r2 = '2'.repeat(32);
const manifest = (sha: string) => ({
  shots: ['a', 'b', 'constructor'].map((c, i) => ({ id: i === 1 ? 's2' : 's1', case: c, sha256: sha })),
});
const revisions = new Map([
  [r1, shotsByCase(manifest('a'.repeat(64)))],
  [r2, shotsByCase(manifest('b'.repeat(64)))],
]);
const anchors: Anchors = { current: r2, shots: (id) => revisions.get(id) };
const comment = (id: string): ReviewComment => ({
  id,
  revision: r1,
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
      { version: 2, product: 'P', cases: { a: { comments } } },
      reviewer,
      now,
      anchors,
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
      { version: 2, product: 'P', cases: { a: { comments } } },
      pushTokenAgent,
      now,
      anchors,
    );
    expect(merged).toMatchObject({
      ok: false,
      failure: { status: 422, message: expect.stringMatching(/And 2 more\.$/) },
    });
  });

  it('refuses a comment id used twice, and treats inherited names as plain case ids', () => {
    const twice = { version: 2 as const, product: 'P', cases: { a: { comments: [comment('c'), comment('c')] } } };
    expect(mergeReview(emptyReview('P'), twice, reviewer, now, anchors)).toMatchObject({ ok: false });
    const odd = { version: 2 as const, product: 'P', cases: { constructor: { comments: [comment('c')] } } };
    expect(mergeReview(emptyReview('P'), odd, reviewer, now, anchors)).toMatchObject({ ok: true });
  });

  it('records a decision on the current revision unless one is named, with that revision’s shots', () => {
    const sent = { version: 2 as const, product: 'P', cases: { a: { decision: 'approved' as const, comments: [] } } };
    const merged = mergeReview(emptyReview('P'), sent, reviewer, now, anchors);
    expect(merged).toMatchObject({
      ok: true,
      value: { cases: { a: { decidedOn: { revision: r2, shots: { s1: 'b'.repeat(64) } } } } },
    });
    const onR1 = { a: { decision: 'approved' as const, decidedOn: { revision: r1 }, comments: [] } };
    expect(mergeReview(emptyReview('P'), { ...sent, cases: onR1 }, reviewer, now, anchors)).toMatchObject({
      value: { cases: { a: { decidedOn: { revision: r1, shots: { s1: 'a'.repeat(64) } } } } },
    });
    const none = { z: { decision: 'approved' as const, comments: [] } };
    expect(mergeReview(emptyReview('P'), { ...sent, cases: none }, reviewer, now, anchors)).toMatchObject({
      value: { cases: { z: { decidedOn: { revision: r2, shots: {} } } } },
    });
  });

  it('names only the revisions a write may need', () => {
    const stored = { version: 2 as const, product: 'P', cases: { a: { comments: [comment('old')] } } };
    const sent = { ...stored, cases: { a: { comments: [comment('old'), { ...comment('new'), revision: r2 }] } } };
    expect([...namedRevisions(stored, sent, 'x'.repeat(32))]).toEqual([r2]);
    const decided = { ...stored, cases: { a: { decision: 'approved' as const, comments: [comment('old')] } } };
    expect([...namedRevisions(stored, decided, 'x'.repeat(32))]).toEqual(['x'.repeat(32)]);
  });

  it('upgrades a legacy review: labels become ids, decisions get the revision current then', () => {
    const refs = [
      { id: r1, label: 'first', createdAt: '2026-12-01T00:00:00.000Z' },
      { id: r2, label: 'second', createdAt: '2026-12-02T00:00:00.000Z' },
    ];
    const legacy = {
      version: 2 as const,
      product: 'P',
      cases: {
        a: {
          decision: 'approved' as const,
          decidedAt: '2026-12-01T12:00:00.000Z',
          decidedBy: 'admin',
          comments: [
            { ...comment('c1'), revision: 'second', at: '2026-12-03T00:00:00.000Z' },
            { ...comment('c2'), revision: 'gone', at: '2026-12-01T06:00:00.000Z' },
            { ...comment('c3'), revision: 'gone' },
          ],
        },
      },
    };
    const file = upgradeLegacy(legacy, refs, (id) => revisions.get(id));
    expect(file.cases.a?.comments.map((c) => c.revision)).toEqual([r2, r1, r1]);
    expect(file.cases.a?.decidedOn).toEqual({ revision: r1, shots: { s1: 'a'.repeat(64) } });
  });

  it('reads If-Match values', () => {
    expect(versionFromIfMatch('"v12"')).toBe(12);
    expect(versionFromIfMatch(' "v0" ')).toBe(0);
    for (const bad of ['v1', '"v01"', 'W/"v1"', '*', '"v1", "v2"', undefined])
      expect(versionFromIfMatch(bad)).toBeUndefined();
  });
});
