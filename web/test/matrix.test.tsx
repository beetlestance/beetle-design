// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { resetStorage } from './helpers.js';
import { nextCell } from '../src/features/review/matrix/gridKeys.js';
import { indexAt, indicesOf, offsetsOf, rangeOf, scrollToShow } from '../src/features/review/matrix/windowing.js';
import { hex, revisionOf } from './matrix-fixture.js';

const URL = '/api/v1/projects/big-app/revisions/latest';

function open(path: string, body: unknown) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    if (String(input) !== URL) throw new Error(`unexpected fetch ${String(input)}`);
    return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const rowIndex = (el: Element) => Number(el.closest('[role="row"]')?.getAttribute('aria-rowindex'));
const press = (el: Element, key: string, extra: object = {}) =>
  act(() => void fireEvent.keyDown(el, { key, ...extra }));

beforeEach(resetStorage);

describe('Matrix', () => {
  it('renders a bounded window of a 20,000-shot revision and moves focus past its edge', async () => {
    const body = revisionOf(2500);
    expect(body.manifest.shots).toHaveLength(19_999);
    open('/projects/big-app/review?view=matrix', body);
    const grid = await screen.findByRole('grid', { name: 'Matrix: cases by skin and viewport' }, { timeout: 5000 });
    expect(grid).toHaveAttribute('aria-colcount', '9');
    expect(grid).toHaveAttribute('aria-rowcount', String(2500 + 10 + 1));
    const cells = within(grid).getAllByRole('gridcell');
    expect(cells.length).toBeGreaterThan(8);
    expect(cells.length).toBeLessThan(500);
    expect(grid.querySelectorAll('img').length).toBeLessThan(500);
    const first = within(grid).getByRole('gridcell', { name: 'Case 0, Scarab, Desktop: 1 finding' });
    expect(first).toHaveAttribute('tabindex', '0');
    expect(first.querySelector('img')).toHaveAttribute('src', `/api/v1/blobs/${hex(999_999)}`);
    expect(first.querySelector('img')).toHaveAttribute('loading', 'lazy');
    expect(within(grid).getByRole('gridcell', { name: 'Case 0, Darkroom, Desktop: not scanned' })).toBeVisible();
    const lastRendered = Math.max(...cells.map(rowIndex));

    // Page Down repeatedly, then arrows: focus crosses the rendered window, which follows it.
    press(first, 'PageDown');
    for (let i = 0; i < 5; i++) press(document.activeElement!, 'PageDown');
    press(document.activeElement!, 'ArrowRight');
    press(document.activeElement!, 'ArrowDown');
    const focused = document.activeElement as HTMLElement;
    expect(focused).toHaveAttribute('role', 'gridcell');
    expect(focused).toHaveAttribute('tabindex', '0');
    expect(focused).toHaveAttribute('aria-colindex', '3');
    expect(rowIndex(focused)).toBeGreaterThan(lastRendered);
    expect(within(grid).queryByRole('gridcell', { name: /^Case 0, / })).toBeNull();
    expect(within(grid).getAllByRole('gridcell').length).toBeLessThan(500);
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1);

    // Ctrl+End reaches the last cell: the missing shot of the last case.
    press(focused, 'End', { ctrlKey: true });
    expect(document.activeElement).toHaveAccessibleName('Case 2499, Darkroom, Phone: missing · Scarab has it');
    expect(document.activeElement).toHaveAttribute('aria-colindex', '9');
    press(document.activeElement!, 'Home', { ctrlKey: true });
    expect(document.activeElement).toBe(within(grid).getByRole('gridcell', { name: /^Case 0, Scarab, Desktop/ }));
  });

  it('opens a cell in Review with Enter or a click, and the tabs keep the place', async () => {
    const router = open('/projects/big-app/review?view=matrix', revisionOf(30));
    const grid = await screen.findByRole('grid');
    expect(screen.getByRole('tab', { name: 'Matrix' })).toHaveAttribute('aria-selected', 'true');
    const cell = within(grid).getByRole('gridcell', { name: /^Case 0, Scarab, Desktop/ });
    press(cell, 'ArrowRight');
    press(document.activeElement!, 'Enter');
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Case 0' })).toBeInTheDocument();
    const search = () => new URLSearchParams(router.state.location.search);
    expect(search().get('view')).toBeNull();
    expect(search().get('shot')).toBe('c0-scarab-laptop');

    // Back to Matrix with 2: focus returns to the shot just reviewed.
    act(() => void fireEvent.keyDown(document.body, { key: '2' }));
    const again = await screen.findByRole('grid');
    expect(within(again).getByRole('gridcell', { name: /^Case 0, Scarab, Laptop/ })).toHaveAttribute('tabindex', '0');
    fireEvent.click(within(again).getByRole('gridcell', { name: /^Case 1, Scarab, Phone/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Case 1' })).toBeInTheDocument();
    expect(search().get('shot')).toBe('c1-scarab-phone');
    fireEvent.click(screen.getByRole('tab', { name: 'Matrix' }));
    expect(await screen.findByRole('grid')).toBeInTheDocument();
    expect(search().get('view')).toBe('matrix');
  });

  it('fits the width by default, steps with - and =, and remembers the choice', async () => {
    open('/projects/big-app/review?view=matrix', revisionOf(30));
    const grid = await screen.findByRole('grid');
    const fit = screen.getByRole('button', { name: 'Fit' });
    expect(fit).toHaveAttribute('aria-pressed', 'true');
    // jsdom's window is 1024 wide. With the filter panel open, Fit reaches the smallest step:
    // tiles 64px high, so Desktop (1440 × 900) is 102 wide.
    const desktop = () => within(grid).getByRole('columnheader', { name: 'Scarab · Desktop' });
    expect(desktop()).toHaveStyle({ width: '102px' });
    // 280px wider, the grid beside the panel has 1024px: tiles 81px high, Desktop 130 wide.
    act(() => {
      window.innerWidth = 1024 + 280;
      window.dispatchEvent(new Event('resize'));
    });
    expect(desktop()).toHaveStyle({ width: '130px' });
    act(() => void fireEvent.keyDown(document.body, { key: '=' }));
    expect(fit).toHaveAttribute('aria-pressed', 'false');
    expect(desktop()).toHaveStyle({ width: '154px' });
    fireEvent.click(screen.getByRole('button', { name: 'Smaller thumbnails' }));
    fireEvent.click(screen.getByRole('button', { name: 'Smaller thumbnails' }));
    expect(screen.getByRole('button', { name: 'Smaller thumbnails' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Whole' }));
    expect(JSON.parse(localStorage.getItem('beetle-design.review.view') ?? '{}')).toMatchObject({
      scale: 64,
      frame: 'whole',
    });
    expect(screen.getByRole('grid')).toHaveClass('frame-whole');
    fireEvent.click(fit);
    expect(desktop()).toHaveStyle({ width: '130px' });
    window.innerWidth = 1024;
  });

  it('maps the old fixed sizes onto steps', async () => {
    localStorage.setItem('beetle-design.review.view', JSON.stringify({ scale: 'large' }));
    open('/projects/big-app/review?view=matrix', revisionOf(30));
    const grid = await screen.findByRole('grid');
    expect(screen.getByRole('button', { name: 'Fit' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(grid).getByRole('columnheader', { name: 'Scarab · Desktop' })).toHaveStyle({ width: '384px' });
  });

  it('filters from the link and the side panel, and keeps focus on the same shot', async () => {
    const router = open('/projects/big-app/review?view=matrix&problem=findings', revisionOf(30));
    let grid = await screen.findByRole('grid');
    expect(within(grid).getByRole('columnheader', { name: '1 of 30 cases' })).toBeInTheDocument();
    const search = () => new URLSearchParams(router.state.location.search);
    const pressed = (name: string | RegExp) => panel.getByRole('button', { name }).getAttribute('aria-pressed');

    // The panel is open on a wide window. A kind of problem in the link shows problems only.
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveAttribute('aria-expanded', 'true');
    const panel = within(screen.getByRole('region', { name: 'Filters' }));
    expect(pressed('All cases')).toBe('false');
    expect(pressed('Problems only')).toBe('true');
    expect(pressed('Findings 1')).toBe('true');
    expect(pressed('Missing shots 1')).toBe('false');
    expect(panel.getByRole('button', { name: 'Not scanned 30' })).toBeInTheDocument();
    expect(panel.getByRole('group', { name: 'Review' })).toBeInTheDocument();
    expect(pressed('Any')).toBe('true');
    expect(panel.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Section 0 1' })).toBeInTheDocument();
    fireEvent.click(panel.getByRole('button', { name: 'Findings 1' }));
    expect(search().getAll('problem')).toEqual([]);
    expect(search().get('show')).toBe('problems');
    fireEvent.click(panel.getByRole('button', { name: 'All cases' }));
    expect(search().get('show')).toBeNull();
    expect(panel.queryByRole('group', { name: 'Problems' })).toBeNull();
    // Review is one choice: a chip replaces the last one; Any clears it.
    fireEvent.click(panel.getByRole('button', { name: 'Not reviewed' }));
    fireEvent.click(panel.getByRole('button', { name: 'Approved' }));
    expect(search().getAll('review')).toEqual(['approved']);
    expect(pressed('Not reviewed')).toBe('false');
    expect(pressed('Any')).toBe('false');
    fireEvent.click(panel.getByRole('button', { name: 'Any' }));
    expect(search().getAll('review')).toEqual([]);
    // No case was approved, so the grid was replaced by the empty state and is back now.
    grid = await screen.findByRole('grid');

    // A section jumps the grid to it and focuses its first case.
    fireEvent.click(panel.getByRole('button', { name: 'Section 5 3' }));
    expect(document.activeElement).toHaveAccessibleName(/^Case 15, Scarab, Desktop/);

    // Focus Case 15, Darkroom, Phone; turning Scarab off keeps it focused in its new column.
    press(document.activeElement!, 'End');
    expect(document.activeElement).toHaveAccessibleName('Case 15, Darkroom, Phone: not scanned');
    expect(pressed('Scarab')).toBe('true');
    fireEvent.click(panel.getByRole('button', { name: 'Scarab' }));
    expect(search().getAll('skin')).toEqual(['darkroom']);
    expect(pressed('Scarab')).toBe('false');
    // The last skin on stays on.
    fireEvent.click(panel.getByRole('button', { name: 'Darkroom' }));
    expect(search().getAll('skin')).toEqual(['darkroom']);
    expect(grid).toHaveAttribute('aria-colcount', '5');
    expect(within(grid).getByRole('gridcell', { name: 'Case 15, Darkroom, Phone: not scanned' })).toHaveAttribute(
      'tabindex',
      '0',
    );

    // Search by id; a case filtered out moves focus to the first one still shown.
    fireEvent.change(panel.getByRole('searchbox', { name: 'Search cases' }), { target: { value: 'c7' } });
    expect(search().get('q')).toBe('c7');
    expect(within(grid).getByRole('columnheader', { name: '1 of 30 cases' })).toBeInTheDocument();
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    expect(within(grid).getByRole('gridcell', { name: /^Case 7, Darkroom, Phone/ })).toHaveAttribute('tabindex', '0');

    // Nothing matches: the screen says so and offers to clear.
    fireEvent.change(panel.getByRole('searchbox'), { target: { value: 'no such case' } });
    expect(screen.getByText('No cases match these filters.').parentElement).toHaveTextContent(
      'No cases match these filters. Nothing in 30 cases contains “no such case”.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('grid')).toHaveAttribute('aria-colcount', '9');
    expect(search().get('view')).toBe('matrix');
    expect(search().get('q')).toBeNull();

    // On a wide window the panel stays open: Escape in it returns focus to the grid, / to the search.
    press(panel.getByRole('searchbox'), 'Escape');
    expect(screen.getByRole('region', { name: 'Filters' })).toBeInTheDocument();
    expect(document.activeElement).toHaveAttribute('role', 'gridcell');
    press(document.activeElement!, '/');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search cases' })));
  });

  it('keeps the panel closed on a narrow window until / or its button, and Escape closes it', async () => {
    const width = window.innerWidth;
    window.innerWidth = 700;
    try {
      open('/projects/big-app/review?view=matrix', revisionOf(30));
      await screen.findByRole('grid');
      expect(screen.queryByRole('region', { name: 'Filters' })).toBeNull();
      press(document.body, '/');
      expect(screen.getByRole('region', { name: 'Filters' })).toBeInTheDocument();
      press(document.body, 'Escape');
      expect(screen.queryByRole('region', { name: 'Filters' })).toBeNull();
      // A section closes the overlay, which covers the grid, and jumps there.
      fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
      fireEvent.click(screen.getByRole('button', { name: 'Section 9 3' }));
      expect(screen.queryByRole('region', { name: 'Filters' })).toBeNull();
      expect(document.activeElement).toHaveAccessibleName(/^Case 27, Scarab, Desktop/);
    } finally {
      window.innerWidth = width;
    }
  });

  it('shows the bundle counts across the top of the grid', async () => {
    open('/projects/big-app/review?view=matrix', revisionOf(30));
    await screen.findByRole('grid');
    const counts = [...document.querySelectorAll('.mx-tools .mx-count')].map((el) => el.textContent);
    expect(counts).toEqual([
      '30 cases',
      '239 shots',
      '1 missing',
      '0 known issues',
      '0 not in case list',
      '1/239 scanned',
      '1 finding',
    ]);
    // Problems link to the screen that lists them; cases and shots are plain text.
    expect(screen.queryByRole('link', { name: '30 cases' })).toBeNull();
    for (const name of ['1 missing', '0 known issues', '0 not in case list', '1/239 scanned'])
      expect(screen.getByRole('link', { name }).getAttribute('href')).toContain('view=coverage');
    fireEvent.click(screen.getByRole('link', { name: '1 finding' }));
    expect(await screen.findByRole('main', { name: /Findings/ })).toBeInTheDocument();
  });

  it('stays windowed at 20,000 shots with filters on', async () => {
    const path = '/projects/big-app/review?view=matrix&viewport=desktop&viewport=phone&problem=unscanned';
    open(path, revisionOf(2500));
    const grid = await screen.findByRole('grid', {}, { timeout: 5000 });
    expect(grid).toHaveAttribute('aria-colcount', '5');
    expect(within(grid).getAllByRole('gridcell').length).toBeLessThan(500);
    // Cases whose number contains 24: 24, 124, 240 to 249, 2400 to 2499 and so on.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search cases' }), { target: { value: 'Case 24' } });
    expect(within(grid).getByRole('columnheader', { name: '154 of 2,500 cases' })).toBeInTheDocument();
    expect(grid).toHaveAttribute('aria-rowcount', String(154 + 10 + 1));
    const cells = within(grid).getAllByRole('gridcell');
    expect(cells.length).toBeGreaterThan(4);
    expect(cells.length).toBeLessThan(500);
    expect(grid.querySelectorAll('img').length).toBeLessThan(500);
  });

  it('folds viewports shot for under 5% of the cases into one toggle', async () => {
    open('/projects/big-app/review?view=matrix', revisionOf(30, { viewport: 'watch', cases: 1 }));
    const grid = await screen.findByRole('grid');
    expect(grid).toHaveAttribute('aria-colcount', String(8 + 1));
    const toggle = screen.getByRole('button', { name: 'More viewports: Watch' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(within(grid).queryByRole('columnheader', { name: 'Scarab · Watch' })).toBeNull();
    fireEvent.click(toggle);
    expect(grid).toHaveAttribute('aria-colcount', String(10 + 1));
    expect(within(grid).getByRole('columnheader', { name: 'Darkroom · Watch' })).toHaveAttribute('aria-colindex', '11');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    // A cell the case expects nothing of says so rather than staying blank.
    const cell = within(grid).getByRole('gridcell', { name: 'Case 1, Scarab, Watch: not captured' });
    expect(cell).toHaveTextContent('not captured');
  });

  it('reads a skin a case leaves out as not captured, never missing', async () => {
    const body = revisionOf(3);
    const last = body.manifest.cases[2] as Record<string, unknown>;
    last.expectedSkins = ['scarab'];
    body.revision.summary.missingShots = 0;
    open('/projects/big-app/review?view=matrix', body);
    const grid = await screen.findByRole('grid');
    expect(within(grid).getByRole('gridcell', { name: 'Case 2, Darkroom, Phone: not captured' })).toBeVisible();
    expect(screen.getByText('missing').parentElement).toHaveTextContent('0 missing');
  });

  it('keeps the fold open in the link, replacing history like the filters', async () => {
    const router = open('/projects/big-app/review?view=matrix', revisionOf(30, { viewport: 'watch', cases: 1 }));
    const search = () => new URLSearchParams(router.state.location.search);
    await screen.findByRole('grid');
    const toggle = screen.getByRole('button', { name: 'More viewports: Watch' });
    fireEvent.click(toggle);
    expect(search().get('more')).toBe('1');
    expect(search().get('view')).toBe('matrix');
    expect(router.state.historyAction).toBe('REPLACE');
    fireEvent.click(toggle);
    expect(search().get('more')).toBeNull();
  });

  it('opens a link with more=1 unfolded', async () => {
    open('/projects/big-app/review?view=matrix&more=1', revisionOf(30, { viewport: 'watch', cases: 1 }));
    const grid = await screen.findByRole('grid');
    expect(grid).toHaveAttribute('aria-colcount', String(10 + 1));
    expect(screen.getByRole('button', { name: 'More viewports: Watch' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('magnifies the focused cell with z, follows focus, and closes with Escape', async () => {
    open('/projects/big-app/review?view=matrix', revisionOf(30));
    const grid = await screen.findByRole('grid');
    const cell = within(grid).getByRole('gridcell', { name: /^Case 0, Scarab, Desktop/ });
    act(() => cell.focus());
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('');
    press(cell, 'z');
    expect(status).toHaveTextContent('Magnifier: Case 0, Scarab, Desktop');
    const loupe = document.querySelector('.mx-loupe');
    expect(loupe).toHaveAttribute('aria-hidden', 'true');
    expect(loupe?.querySelector('img:last-child')).toHaveAttribute('src', `/api/v1/blobs/${hex(1)}`);
    act(() => void fireEvent.keyUp(cell, { key: 'z' }));
    press(cell, 'ArrowRight');
    expect(status).toHaveTextContent('Magnifier: Case 0, Scarab, Laptop');
    press(document.activeElement!, 'Escape');
    expect(status).toHaveTextContent('');
    expect(document.querySelector('.mx-loupe')).toBeNull();

    // Held ⌥ over a cell shows that cell until it is released.
    const other = within(grid).getByRole('gridcell', { name: /^Case 2, Darkroom, Tablet/ });
    fireEvent.pointerMove(other);
    press(document.body, 'Alt');
    expect(status).toHaveTextContent('Magnifier: Case 2, Darkroom, Tablet');
    act(() => void fireEvent.keyUp(document.body, { key: 'Alt' }));
    expect(status).toHaveTextContent('');

    // z typed in the search field types; it does not open the magnifier.
    press(screen.getByRole('searchbox'), 'z');
    expect(status).toHaveTextContent('');

    // The toolbar's magnifier stays on: the focused cell, then the cell under the pointer.
    fireEvent.pointerLeave(grid);
    const button = screen.getByRole('button', { name: 'Magnifier' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(status).toHaveTextContent('Magnifier: Case 0, Scarab, Laptop');
    fireEvent.pointerMove(other);
    expect(status).toHaveTextContent('Magnifier: Case 2, Darkroom, Tablet');
    fireEvent.pointerLeave(grid);
    expect(status).toHaveTextContent('Magnifier: Case 0, Scarab, Laptop');
    fireEvent.click(button);
    expect(status).toHaveTextContent('');
  });
});

describe('matrix windowing', () => {
  const offsets = offsetsOf([40, 100, 100, 100, 40, 100]);

  it('finds items by position and the range on screen', () => {
    expect(offsets).toEqual([0, 40, 140, 240, 340, 380, 480]);
    expect(indexAt(offsets, 0)).toBe(0);
    expect(indexAt(offsets, 39)).toBe(0);
    expect(indexAt(offsets, 40)).toBe(1);
    expect(indexAt(offsets, 10_000)).toBe(5);
    expect(rangeOf(offsets, 150, 100, 0)).toEqual({ first: 2, end: 4 });
    expect(rangeOf(offsets, 150, 100, 1)).toEqual({ first: 1, end: 5 });
    expect(rangeOf(offsets, 0, 10_000, 3)).toEqual({ first: 0, end: 6 });
    expect(rangeOf(offsets, 0, 0, 3)).toEqual({ first: 0, end: 0 });
    expect(rangeOf([0], 0, 100, 3)).toEqual({ first: 0, end: 0 });
  });

  it('keeps the focused item rendered and scrolls just enough to show it', () => {
    expect(indicesOf({ first: 2, end: 4 }, 0)).toEqual([0, 2, 3]);
    expect(indicesOf({ first: 2, end: 4 }, 3)).toEqual([2, 3]);
    expect(indicesOf({ first: 2, end: 4 }, 5)).toEqual([2, 3, 5]);
    expect(scrollToShow(offsets, 1, 0, 200)).toBe(0);
    expect(scrollToShow(offsets, 3, 0, 200)).toBe(140);
    expect(scrollToShow(offsets, 0, 140, 200)).toBe(0);
    // An item taller than the screen shows its top.
    expect(scrollToShow(offsets, 1, 0, 50)).toBe(40);
  });

  it('moves focus by the grid keys and stops at the edges', () => {
    const size = { rows: 100, cols: 8, page: 7 };
    expect(nextCell('ArrowDown', false, { row: 0, col: 0 }, size)).toEqual({ row: 1, col: 0 });
    expect(nextCell('ArrowUp', false, { row: 0, col: 3 }, size)).toEqual({ row: 0, col: 3 });
    expect(nextCell('ArrowRight', false, { row: 5, col: 7 }, size)).toEqual({ row: 5, col: 7 });
    expect(nextCell('PageDown', false, { row: 95, col: 2 }, size)).toEqual({ row: 99, col: 2 });
    expect(nextCell('PageUp', false, { row: 10, col: 2 }, size)).toEqual({ row: 3, col: 2 });
    expect(nextCell('Home', false, { row: 10, col: 5 }, size)).toEqual({ row: 10, col: 0 });
    expect(nextCell('End', true, { row: 10, col: 5 }, size)).toEqual({ row: 99, col: 7 });
    expect(nextCell('x', false, { row: 0, col: 0 }, size)).toBeUndefined();
    expect(nextCell('ArrowDown', false, { row: 0, col: 0 }, { rows: 0, cols: 0, page: 1 })).toBeUndefined();
  });
});
