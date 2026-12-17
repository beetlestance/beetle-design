// @vitest-environment jsdom
/* Matrix's Changed since, and the comparison's pure parts: matching, the dock's modes and the
   Diff's pixel test. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { checkComparisonResponse } from '@beetle-design/contracts';
import { routes } from '../src/app/App.js';
import { json, resetStorage } from './helpers.js';
import { revision } from './revision-fixture.js';
import {
  AFTER,
  API,
  BEFORE,
  beforeRevision,
  compareUrl,
  comparison,
  LIST_URL,
  oneRevision,
  twoRevisions,
} from './compare-fixture.js';
import { buildIndex, pairOf } from '../src/features/review/compare/matching.js';
import { beforeModes, boardModes, nextMode, shownMode } from '../src/features/review/compare/modes.js';
import { DIM, diffPixels, LIT, MAX_PIXELS, workingScale } from '../src/features/review/compare/diffPixels.js';

type Answer = () => Response;

function open(path: string, given: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    [`${API}/revisions/latest`]: () => json(revision),
    [`${API}/revisions/${AFTER}`]: () => json(revision),
    [`${API}/revisions/${BEFORE}`]: () => json(beforeRevision),
    [LIST_URL]: () => json(twoRevisions),
    [compareUrl()]: () => json(comparison),
    ...given,
  };
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const answer = answers[String(input)];
    if (!answer) throw new TypeError(`Failed to fetch ${String(input)}`);
    return answer();
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, fetch };
}

const search = (router: ReturnType<typeof open>['router']) => new URLSearchParams(router.state.location.search);
const grid = () => screen.findByRole('grid', { name: /^Matrix/ });

beforeEach(resetStorage);

describe('Matrix: Changed since', () => {
  it('picks the previous revision, keeps the cases with a change, rings them and lists removed captures last', async () => {
    const { router } = open('/projects/scarab-app/review?view=matrix');
    await grid();
    const chip = await screen.findByRole('button', { name: /^Changed since abc122/ });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(chip);
    await waitFor(() => expect(search(router).get('before')).toBe(BEFORE));
    expect(search(router).get('changed')).toBe('1');
    expect(search(router).get('revision')).toBe(AFTER);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Changed since abc122/ })).toHaveAttribute('aria-pressed', 'true'),
    );

    const g = await grid();
    const changed = await within(g).findByRole('gridcell', {
      name: 'Home page, Scarab, Desktop: changed, not scanned',
    });
    expect(changed).toHaveClass('chg-changed');
    expect(within(g).getByRole('gridcell', { name: 'Home page, Scarab, Phone: added, not scanned' })).toHaveClass(
      'chg-added',
    );
    // Unchanged in a row with a change: dimmed, not hidden.
    const same = within(g).getByRole('gridcell', {
      name: 'Home page, Darkroom, Desktop: unchanged, not scanned',
    });
    expect(same).toHaveClass('chg-unchanged');
    expect(document.querySelector('.mx.has-changes')).not.toBeNull();
    // Removed captures: their own rows after the rest, opening Review on the capture.
    expect(within(g).getByRole('rowheader', { name: /^Only in the earlier revision · 1 capture$/ })).toBeVisible();
    expect(within(g).getByText('Still in this revision, without these captures')).toBeInTheDocument();
    const removed = within(g).getByRole('gridcell', { name: 'Upgrade, Scarab, Desktop: removed' });
    fireEvent.click(removed);
    await waitFor(() => expect(search(router).get('view')).toBeNull());
    expect(search(router).get('removed')).toBe('upgrade-scarab-desktop');
    expect(search(router).get('before')).toBe(BEFORE);
  });

  it('leads the counts row with the change counts', async () => {
    open(`/projects/scarab-app/review?view=matrix&before=${BEFORE}&changed=1`);
    await grid();
    await waitFor(() => expect(document.querySelectorAll('.cmp-count')).toHaveLength(4));
    const counts = [...document.querySelectorAll('.cmp-count')].map((el) => el.textContent);
    expect(counts).toEqual(['1 changed', '1 added', '1 removed', '3 ambiguous']);
  });

  it('opens Review comparing when a changed cell is clicked', async () => {
    const { router } = open(`/projects/scarab-app/review?view=matrix&before=${BEFORE}&changed=1`);
    const g = await grid();
    fireEvent.click(await within(g).findByRole('gridcell', { name: /Home page, Scarab, Desktop: changed, / }));
    await waitFor(() => expect(search(router).get('view')).toBeNull());
    expect(search(router).get('before')).toBe(BEFORE);
    expect(search(router).get('shot')).toBe('home-scarab-desktop');
  });

  it('is off with the reason when the project has one revision', async () => {
    open('/projects/scarab-app/review?view=matrix', { [LIST_URL]: () => json(oneRevision) });
    await grid();
    const chip = await screen.findByRole('button', { name: 'Changed since: only one revision' });
    expect(chip).toBeDisabled();
    expect(screen.getByText('This project has one revision: push another bundle to compare.')).toBeInTheDocument();
  });

  it('says when the link names no revision here, with the previous one as the way on', async () => {
    const other = 'd'.repeat(32);
    const { router } = open(`/projects/scarab-app/review?view=matrix&before=${other}&changed=1`, {
      [compareUrl(other)]: () => json({ error: 'revision_not_found', message: 'No such revision.' }, 404),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('which is not a revision of this project');
    fireEvent.click(screen.getByRole('button', { name: 'Compare with abc122' }));
    await waitFor(() => expect(search(router).get('before')).toBe(BEFORE));
  });

  it('says nothing changed, with ways out, when no case has a change', async () => {
    const none = {
      ...comparison,
      counts: { changed: 0, added: 0, removed: 0, ambiguous: 0, unchanged: 4 },
      entries: [],
    };
    open(`/projects/scarab-app/review?view=matrix&before=${BEFORE}&changed=1`, { [compareUrl()]: () => json(none) });
    expect(await screen.findByText(/Nothing changed since abc122/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show every case' })).toBeInTheDocument();
  });
});

describe('Comparison index', () => {
  const checked = checkComparisonResponse(comparison);
  if (!checked.ok) throw new Error(checked.errors.join('; '));
  const index = buildIndex(checked.value);

  it('counts the changes and finds each After shot', () => {
    expect(index.changes).toBe(6);
    expect(index.ofShot('home-scarab-desktop')?.kind).toBe('changed');
    expect(index.ofShot('home-darkroom-desktop')).toBeUndefined();
    expect(index.removed.map((e) => e.before?.shot)).toEqual(['upgrade-scarab-desktop']);
    expect([...index.changedCases].sort()).toEqual(['checkout-error', 'home']);
    expect(index.kindsOf('home')).toEqual({ changed: 1, added: 1 });
  });

  it('pairs an unchanged shot with itself and an ambiguous slot with its candidates', () => {
    const shot = (id: string, c: string) => ({
      id,
      case: 'x',
      variant: '',
      skin: 'scarab',
      viewport: 'desktop',
      file: '',
      width: 10,
      height: 10,
      sha256: c.repeat(64),
    });
    const same = pairOf(index, shot('home-darkroom-desktop', 'b'), 0);
    expect(same?.kind).toBe('unchanged');
    expect(same?.before?.sha256).toBe('b'.repeat(64));
    const ambiguous = pairOf(index, shot('checkout-error-scarab-desktop', 'd'), 1);
    expect(ambiguous?.kind).toBe('ambiguous');
    expect(ambiguous?.befores.map((b) => b.shot)).toEqual(['checkout-error-old-1', 'checkout-error-old-2']);
    expect(ambiguous?.before?.shot).toBe('checkout-error-old-2');
  });
});

describe('Dock modes', () => {
  const labels = { before: 'abc122', after: 'abc123' };

  it('without a board, only Alone and Both skins can show the shot', () => {
    const off = boardModes(false, true)
      .filter((m) => m.disabled)
      .map((m) => m.key);
    expect(off).toEqual(['beside', 'swipe', 'diff']);
    expect(shownMode(boardModes(false, true), 'swipe')).toBe('alone');
  });

  it('Swipe and Diff need both captures; a removed capture shows Beside only', () => {
    const enabled = (kind: Parameters<typeof beforeModes>[0]) =>
      beforeModes(kind, true, labels)
        .filter((m) => !m.disabled)
        .map((m) => m.key);
    expect(enabled('changed')).toEqual(['beside', 'alone', 'swipe', 'diff', 'skins']);
    expect(enabled('added')).toEqual(['beside', 'alone', 'skins']);
    expect(enabled('ambiguous')).toEqual(['beside', 'alone', 'skins']);
    expect(enabled('removed')).toEqual(['beside']);
    expect(nextMode(beforeModes('added', false, labels), 'alone')).toBe('beside');
  });
});

describe('Diff pixels', () => {
  it('lights pixels that differ and dims the rest', () => {
    const after = new Uint8ClampedArray([10, 10, 10, 255, 200, 0, 0, 255]);
    const before = new Uint8ClampedArray([10, 10, 10, 255, 0, 0, 0, 255]);
    const out = new Uint8ClampedArray(8);
    const lit = diffPixels(after, before, out, 3);
    expect(lit).toBe(1);
    expect([...out.slice(4, 8)]).toEqual([...LIT, 255]);
    expect(out[0]).toBeLessThan(10 * DIM + 1);
  });

  it('draws large images at a smaller working scale', () => {
    expect(workingScale(1440, 900)).toBe(1);
    expect(workingScale(4000, 4000) * 4000 * workingScale(4000, 4000) * 4000).toBeLessThanOrEqual(MAX_PIXELS);
  });
});
