import { checkReviewFile as check } from '@beetle-design/contracts';

/** The example in docs/plans/active/review-file.md, with the actors the installation adds. */
const example = {
  version: 2,
  product: 'Beetle Lab',
  cases: {
    'engines-unavailable': {
      decision: 'changes',
      decidedAt: '2026-12-13T10:20:00Z',
      decidedBy: 'admin',
      decidedOn: {
        revision: '25a32ec5'.repeat(4),
        shots: { 'scarab:engines-unavailable-desktop': '4f4bd76fa23e8410'.repeat(4) },
      },
      comments: [
        {
          id: 'c-01HF3',
          at: '2026-12-13T10:20:00Z',
          by: 'admin',
          revision: '25a32ec5'.repeat(4),
          shot: 'scarab:engines-unavailable-desktop',
          sha256: '4f4bd76fa23e8410'.repeat(4),
          pin: { x: 412, y: 384 },
          text: 'Unavailable should read as a warning, not success.',
          status: 'fixed',
          resolution: {
            revision: '9b1c0d2e',
            note: 'Status uses the warning tone in both skins.',
            at: '2026-12-13T11:02:00Z',
            by: 'token:push',
          },
        },
      ],
    },
  },
};

describe('review file schema', () => {
  it('accepts the plan’s example', () => {
    expect(check(example)).toMatchObject({ ok: true });
  });

  it('accepts a file without the fields the installation sets', () => {
    const comment: Record<string, unknown> = { ...example.cases['engines-unavailable'].comments[0] };
    delete comment.at;
    delete comment.by;
    expect(check({ version: 2, product: 'P', cases: { a: { comments: [comment] } } })).toMatchObject({ ok: true });
  });

  it('takes a resolution’s revision as a label or an id, and refuses an empty or overlong one', () => {
    const named = (revision: string) => {
      const comment = example.cases['engines-unavailable'].comments[0];
      const resolution = { ...comment?.resolution, revision };
      return check({ version: 2, product: 'P', cases: { a: { comments: [{ ...comment, resolution }] } } });
    };
    expect(named('9b1c0d2e')).toMatchObject({ ok: true });
    expect(named('9b1c0d2e'.repeat(4))).toMatchObject({ ok: true });
    expect(named('')).toMatchObject({ ok: false });
    expect(named('x'.repeat(121))).toMatchObject({ ok: false });
  });

  it.each([
    ['an unknown decision', { decision: 'maybe', comments: [] }],
    ['an unknown actor', { decision: 'approved', decidedBy: 'someone', comments: [] }],
    ['a case without comments', { decision: 'approved' }],
    ['decidedOn without a decision', { decidedOn: { revision: 'a'.repeat(32) }, comments: [] }],
    ['decidedOn naming a label', { decision: 'approved', decidedOn: { revision: 'r1' }, comments: [] }],
  ])('refuses %s', (_name, entry) => {
    expect(check({ version: 2, product: 'P', cases: { a: entry } })).toMatchObject({ ok: false });
  });

  it('refuses a comment that names a revision label instead of its id, and version 1', () => {
    const entry = example.cases['engines-unavailable'];
    const labelled = { ...entry, comments: [{ ...entry.comments[0], revision: '25a32ec5' }] };
    expect(check({ ...example, cases: { a: labelled } })).toMatchObject({ ok: false });
    expect(check({ ...example, version: 1 })).toMatchObject({ ok: false });
  });

  it('refuses a case id that is not an id', () => {
    expect(check({ version: 2, product: 'P', cases: { '../x': { comments: [] } } })).toMatchObject({ ok: false });
  });
});
