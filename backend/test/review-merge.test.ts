import { mergeReview } from '../src/domain/review-merge.js';
import { namedRevisions, revisionByName, shotsByCase, type Anchors } from '../src/domain/review-anchors.js';
import { upgradeLegacy, upgradeResolutions } from '../src/domain/review-legacy.js';
import { emptyReview, pushTokenAgent, reviewer, versionFromIfMatch, type ReviewComment } from '../src/domain/review.js';

const now = '2026-12-13T10:20:00.000Z';
const owner = reviewer('user:0123456789abcdef');
const r1 = '1'.repeat(32);
const r2 = '2'.repeat(32);
const manifest = (sha: string) => ({
  shots: ['a', 'b', 'constructor'].map((c, i) => ({ id: i === 1 ? 's2' : 's1', case: c, sha256: sha })),
});
const revisions = new Map([
  [r1, shotsByCase(manifest('a'.repeat(64)))],
  [r2, shotsByCase(manifest('b'.repeat(64)))],
]);
const r3 = '3'.repeat(32);
const refs = [
  { id: r1, label: 'first', createdAt: '2026-12-01T00:00:00.000Z' },
  { id: r2, label: 'second', createdAt: '2026-12-02T00:00:00.000Z' },
  { id: r3, label: 'second', createdAt: '2026-12-03T00:00:00.000Z' },
];
const anchors: Anchors = {
  current: r2,
  shots: (id) => revisions.get(id),
  revisionNamed: (name) => revisionByName(refs, name),
};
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
      owner,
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
    expect(mergeReview(emptyReview('P'), twice, owner, now, anchors)).toMatchObject({ ok: false });
    const odd = { version: 2 as const, product: 'P', cases: { constructor: { comments: [comment('c')] } } };
    expect(mergeReview(emptyReview('P'), odd, owner, now, anchors)).toMatchObject({ ok: true });
  });

  it('records a decision on the current revision unless one is named, with that revision’s shots', () => {
    const sent = { version: 2 as const, product: 'P', cases: { a: { decision: 'approved' as const, comments: [] } } };
    const merged = mergeReview(emptyReview('P'), sent, owner, now, anchors);
    expect(merged).toMatchObject({
      ok: true,
      value: { cases: { a: { decidedOn: { revision: r2, shots: { s1: 'b'.repeat(64) } } } } },
    });
    const onR1 = { a: { decision: 'approved' as const, decidedOn: { revision: r1 }, comments: [] } };
    expect(mergeReview(emptyReview('P'), { ...sent, cases: onR1 }, owner, now, anchors)).toMatchObject({
      value: { cases: { a: { decidedOn: { revision: r1, shots: { s1: 'a'.repeat(64) } } } } },
    });
    const none = { z: { decision: 'approved' as const, comments: [] } };
    expect(mergeReview(emptyReview('P'), { ...sent, cases: none }, owner, now, anchors)).toMatchObject({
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

  it('stores a fix’s revision as an id: an id as sent, a label as the newest revision with it', () => {
    const stored = { version: 2 as const, product: 'P', cases: { a: { comments: [comment('c1'), comment('c2')] } } };
    const fix = (c: ReviewComment, revision: string): ReviewComment => ({
      ...c,
      status: 'fixed',
      resolution: { revision, note: 'Wider.' },
    });
    const sent = { ...stored, cases: { a: { comments: [fix(comment('c1'), 'second'), fix(comment('c2'), r1)] } } };
    const merged = mergeReview(stored, sent, pushTokenAgent, now, anchors);
    expect(merged.ok && merged.value.cases.a?.comments.map((c) => c.resolution?.revision)).toEqual([r3, r1]);
    const unknown = { ...stored, cases: { a: { comments: [fix(comment('c1'), 'third'), comment('c2')] } } };
    expect(mergeReview(stored, unknown, pushTokenAgent, now, anchors)).toMatchObject({
      ok: false,
      failure: { status: 422, message: expect.stringMatching(/"third", which this project does not have; push that/) },
    });
  });

  it('reads resolutions stored with labels as ids: pushed by then, else the next push', () => {
    const fixedOn = (id: string, revision: string, at: string): ReviewComment => ({
      ...comment(id),
      status: 'fixed',
      resolution: { revision, note: 'Wider.', at, by: 'token:push' },
    });
    const stored = {
      version: 2 as const,
      product: 'P',
      cases: {
        a: {
          comments: [
            fixedOn('c1', 'second', '2026-12-02T12:00:00.000Z'),
            fixedOn('c2', 'second', '2026-12-01T12:00:00.000Z'),
            fixedOn('c3', 'gone', '2026-12-01T12:00:00.000Z'),
            fixedOn('c4', r1, '2026-12-01T12:00:00.000Z'),
          ],
        },
      },
    };
    const file = upgradeResolutions(stored, refs);
    expect(file.cases.a?.comments.map((c) => c.resolution?.revision)).toEqual([r2, r2, 'gone', r1]);
  });

  it('upgrades a legacy review: labels become ids, decisions get the revision current then', () => {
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
    const file = upgradeLegacy(legacy, refs.slice(0, 2), (id) => revisions.get(id));
    expect(file.cases.a?.comments.map((c) => c.revision)).toEqual([r2, r1, r1]);
    expect(file.cases.a?.decidedOn).toEqual({ revision: r1, shots: { s1: 'a'.repeat(64) } });
  });

  it('stamps who resolved a comment and when, and refuses a changed stamp', () => {
    const fixed: ReviewComment = {
      ...comment('c1'),
      status: 'fixed',
      resolution: { revision: r2, note: 'Wider.', at: now, by: 'token:push' },
    };
    const stored = { version: 2 as const, product: 'P', cases: { a: { comments: [fixed] } } };
    const sent = { ...stored, cases: { a: { comments: [{ ...fixed, status: 'resolved' as const }] } } };
    const later = '2026-12-13T11:00:00.000Z';
    const merged = mergeReview(stored, sent, owner, later, anchors);
    expect(merged.ok && merged.value.cases.a?.comments[0]).toMatchObject({
      status: 'resolved',
      resolvedAt: later,
      resolvedBy: 'user:0123456789abcdef',
    });
    if (!merged.ok) throw new Error('not merged');
    const forged = structuredClone(merged.value);
    const first = forged.cases.a?.comments[0];
    if (first) first.resolvedBy = 'local';
    expect(mergeReview(merged.value, forged, owner, later, anchors)).toMatchObject({
      ok: false,
      failure: { message: expect.stringMatching(/changes resolvedAt or resolvedBy/) },
    });
    const reopened = { ...stored, cases: { a: { comments: [{ ...fixed, status: 'reopened' as const }] } } };
    const back = mergeReview(stored, reopened, owner, later, anchors);
    expect(back.ok && back.value.cases.a?.comments[0]).not.toHaveProperty('resolvedBy');
  });

  it('reads If-Match values', () => {
    expect(versionFromIfMatch('"v12"')).toBe(12);
    expect(versionFromIfMatch(' "v0" ')).toBe(0);
    for (const bad of ['v1', '"v01"', 'W/"v1"', '*', '"v1", "v2"', undefined])
      expect(versionFromIfMatch(bad)).toBeUndefined();
  });
});
