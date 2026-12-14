// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
    expect(document.activeElement).toHaveAccessibleName('Case 2499, Darkroom, Phone: missing');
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
    // jsdom's window is 1024 wide: Fit makes tiles 81px high, so Desktop (1440 × 900) is 130 wide.
    const desktop = () => within(grid).getByRole('columnheader', { name: 'Scarab · Desktop' });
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
  });

  it('maps the old fixed sizes onto steps', async () => {
    localStorage.setItem('beetle-design.review.view', JSON.stringify({ scale: 'large' }));
    open('/projects/big-app/review?view=matrix', revisionOf(30));
    const grid = await screen.findByRole('grid');
    expect(screen.getByRole('button', { name: 'Fit' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(grid).getByRole('columnheader', { name: 'Scarab · Desktop' })).toHaveStyle({ width: '384px' });
  });

  it('filters from the link and the card, with counts, and keeps focus on the same shot', async () => {
    const router = open('/projects/big-app/review?view=matrix&problem=findings', revisionOf(30));
    const grid = await screen.findByRole('grid');
    expect(within(grid).getByRole('columnheader', { name: '1 of 30 cases' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters · 1' })).toHaveAttribute('aria-expanded', 'false');
    const search = () => new URLSearchParams(router.state.location.search);

    // / opens the card on the search field; counts are faceted: each group ignores its own choices.
    act(() => void fireEvent.keyDown(document.body, { key: '/' }));
    const card = screen.getByRole('region', { name: 'Filters' });
    expect(within(card).getByRole('checkbox', { name: 'Findings 1' })).toBeChecked();
    expect(within(card).getByRole('checkbox', { name: 'Missing shots 1' })).not.toBeChecked();
    expect(within(card).getByRole('checkbox', { name: 'Not scanned 30' })).toBeInTheDocument();
    expect(within(card).getByRole('checkbox', { name: 'Not reviewed 1' })).toBeInTheDocument();
    expect(within(card).getByRole('checkbox', { name: 'Section 0 1' })).toBeInTheDocument();
    expect(within(card).getByRole('checkbox', { name: 'Section 1 0' })).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('checkbox', { name: 'Findings 1' }));
    expect(search().getAll('problem')).toEqual([]);

    // Focus Case 0, Darkroom, Phone; showing Darkroom only keeps it focused in its new column.
    const cell = within(grid).getByRole('gridcell', { name: /^Case 0, Scarab, Desktop/ });
    press(cell, 'End');
    expect(document.activeElement).toHaveAccessibleName('Case 0, Darkroom, Phone: not scanned');
    fireEvent.click(within(card).getByRole('checkbox', { name: /^Scarab / }));
    fireEvent.click(within(card).getByRole('checkbox', { name: /^Scarab / }));
    fireEvent.click(within(card).getByRole('checkbox', { name: /^Darkroom / }));
    expect(search().getAll('skin')).toEqual(['darkroom']);
    expect(grid).toHaveAttribute('aria-colcount', '5');
    expect(within(grid).getByRole('gridcell', { name: 'Case 0, Darkroom, Phone: not scanned' })).toHaveAttribute(
      'tabindex',
      '0',
    );

    // Search by id; a case filtered out moves focus to the first one still shown.
    fireEvent.change(within(card).getByRole('searchbox', { name: 'Search cases' }), { target: { value: 'c7' } });
    expect(search().get('q')).toBe('c7');
    expect(within(grid).getByRole('columnheader', { name: '1 of 30 cases' })).toBeInTheDocument();
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    expect(within(grid).getByRole('gridcell', { name: /^Case 7, Darkroom, Phone/ })).toHaveAttribute('tabindex', '0');

    // Nothing matches: the screen says so and offers to clear.
    fireEvent.change(within(card).getByRole('searchbox'), { target: { value: 'no such case' } });
    expect(screen.getByText('No case matches the filters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('grid')).toHaveAttribute('aria-colcount', '9');
    expect(search().get('view')).toBe('matrix');
    expect(search().get('q')).toBeNull();

    // Escape closes the card and returns focus to its button.
    act(
      () =>
        void fireEvent.keyDown(within(screen.getByRole('region', { name: 'Filters' })).getByRole('searchbox'), {
          key: 'Escape',
        }),
    );
    expect(screen.queryByRole('region', { name: 'Filters' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Filters' }));
  });

  it('stays windowed at 20,000 shots with filters on', async () => {
    const path = '/projects/big-app/review?view=matrix&viewport=desktop&viewport=phone&problem=unscanned';
    open(path, revisionOf(2500));
    const grid = await screen.findByRole('grid', {}, { timeout: 5000 });
    expect(grid).toHaveAttribute('aria-colcount', '5');
    expect(within(grid).getAllByRole('gridcell').length).toBeLessThan(500);
    fireEvent.click(screen.getByRole('button', { name: 'Filters · 3' }));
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
    expect(grid).toHaveAttribute('aria-colcount', String(8 + 2));
    const toggle = within(grid).getByRole('button', { name: '1 more viewport' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(grid).queryByRole('columnheader', { name: 'Scarab · Watch' })).toBeNull();
    fireEvent.click(toggle);
    expect(grid).toHaveAttribute('aria-colcount', String(10 + 2));
    expect(within(grid).getByRole('columnheader', { name: 'Darkroom · Watch' })).toHaveAttribute('aria-colindex', '11');
    expect(within(grid).getByRole('button', { name: 'Fold 1 viewport' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the fold open in the link, replacing history like the filters', async () => {
    const router = open('/projects/big-app/review?view=matrix', revisionOf(30, { viewport: 'watch', cases: 1 }));
    const search = () => new URLSearchParams(router.state.location.search);
    const grid = await screen.findByRole('grid');
    fireEvent.click(within(grid).getByRole('button', { name: '1 more viewport' }));
    expect(search().get('more')).toBe('1');
    expect(search().get('view')).toBe('matrix');
    expect(router.state.historyAction).toBe('REPLACE');
    fireEvent.click(within(grid).getByRole('button', { name: 'Fold 1 viewport' }));
    expect(search().get('more')).toBeNull();
  });

  it('opens a link with more=1 unfolded', async () => {
    open('/projects/big-app/review?view=matrix&more=1', revisionOf(30, { viewport: 'watch', cases: 1 }));
    const grid = await screen.findByRole('grid');
    expect(grid).toHaveAttribute('aria-colcount', String(10 + 2));
    expect(within(grid).getByRole('button', { name: 'Fold 1 viewport' })).toHaveAttribute('aria-expanded', 'true');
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
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    press(screen.getByRole('searchbox'), 'z');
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
