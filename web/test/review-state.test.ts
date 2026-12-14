import { checkFix, fixNote, type ReviewComment } from '../src/features/review/reviewState.js';

const comment: ReviewComment = {
  id: 'c-1',
  revision: 'e'.repeat(32),
  shot: 'home-desktop',
  sha256: '9'.repeat(64),
  text: 'Title is cut off.',
  status: 'fixed',
  resolution: { revision: 'f'.repeat(32), note: 'Title wraps now.' },
};

describe('the check on a fixed comment', () => {
  it('compares the shot commented on with the same shot in the revision with the fix', () => {
    const inFix = (sha256: string | undefined) => () => sha256;
    expect(checkFix(comment, inFix('9'.repeat(64)))).toBe('unchanged');
    expect(checkFix(comment, inFix('a'.repeat(64)))).toBe('changed');
    expect(checkFix(comment, inFix(undefined))).toBe('removed');
    expect(checkFix(comment, undefined)).toBe('unknown');
  });

  it('says so in one sentence naming that revision', () => {
    expect(fixNote('unchanged', 'r2')).toBe(
      'Fixed, but the screenshot in revision r2 is the one this comment was made on.',
    );
    expect(fixNote('changed', 'r2')).toBe('Fixed, waiting for you: the screenshot changed in revision r2.');
    expect(fixNote('removed', 'r2')).toBe('Fixed, waiting for you: revision r2 does not have this shot.');
    expect(fixNote('unknown', 'r2')).toBe('Fixed, waiting for you.');
  });
});
