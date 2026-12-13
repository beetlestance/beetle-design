// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { resetStorage } from './helpers.js';
import { nextCell } from '../src/features/review/matrix/gridKeys.js';
import { indexAt, indicesOf, offsetsOf, rangeOf, scrollToShow } from '../src/features/review/matrix/windowing.js';

const hex = (n: number) => n.toString(16).padStart(64, '0');
const SKINS = ['scarab', 'darkroom'];
const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop', width: 1440 },
  { id: 'laptop', label: 'Laptop', width: 1280 },
  { id: 'tablet', label: 'Tablet', width: 820 },
  { id: 'phone', label: 'Phone', width: 390 },
];

/** A revision with `cases` cases in 10 sections, each shot at every skin and viewport. The
    first case has a finding and its first shot is the only one scanned; the last case is missing
    its Darkroom Phone shot. */
function revisionOf(cases: number) {
  const shots: { id: string; file: string; sha256: string }[] = [];
  const files: Record<string, string> = {};
  const images: Record<string, unknown> = {};
  const thumb = hex(999_999);
  for (let c = 0; c < cases; c++)
    for (const skin of SKINS)
      for (const vp of VIEWPORTS) {
        if (c === cases - 1 && skin === 'darkroom' && vp.id === 'phone') continue;
        const n = shots.length + 1;
        const height = vp.id === 'phone' ? 844 : 900;
        const s = {
          id: `c${c}-${skin}-${vp.id}`,
          case: `c${c}`,
          variant: '',
          skin,
          viewport: vp.id,
          file: `shots/${n}.png`,
          width: vp.width,
          height,
          sha256: hex(n),
        };
        shots.push(s);
        files[s.file] = s.sha256;
        images[s.sha256] = { width: vp.width, height, thumbnail: { sha256: thumb, width: 480, height: 300 } };
      }
  const manifest = {
    version: 1,
    product: { name: 'Big app', revision: 'r1', generatedAt: '2026-12-13T05:00:00Z', generator: 'test 1' },
    skins: SKINS.map((id) => ({ id, label: id[0]?.toUpperCase() + id.slice(1) })),
    viewports: VIEWPORTS,
    cases: Array.from({ length: cases }, (_, c) => ({
      id: `c${c}`,
      section: `Section ${Math.floor((c * 10) / cases)}`,
      title: `Case ${c}`,
      status: 'captured',
      expectedViewports: VIEWPORTS.map((v) => v.id),
    })),
    shots,
    scans: [{ shot: shots[0]?.id, tool: 'axe' }],
    findings: [{ shot: shots[0]?.id, tool: 'axe', rule: 'color-contrast', impact: 'serious', message: 'Low contrast' }],
    boards: [],
  };
  const summary = {
    cases,
    shots: shots.length,
    skins: 2,
    viewports: 4,
    boards: 0,
    scannedShots: 1,
    findings: 1,
    missingShots: 1,
  };
  return {
    project: { id: 'big-app', name: 'Big app' },
    revision: { id: 'r'.repeat(32), label: 'r1', createdAt: '2026-12-13T05:00:00Z', summary },
    manifest,
    files,
    images,
  };
}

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

  it('changes scale with - and =, remembered with the other view choices', async () => {
    open('/projects/big-app/review?view=matrix', revisionOf(30));
    await screen.findByRole('grid');
    expect(screen.getByRole('button', { name: 'Medium' })).toHaveAttribute('aria-pressed', 'true');
    act(() => void fireEvent.keyDown(document.body, { key: '=' }));
    expect(screen.getByRole('button', { name: 'Large' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Whole' }));
    expect(JSON.parse(localStorage.getItem('beetle-design.review.view') ?? '{}')).toMatchObject({
      scale: 'large',
      frame: 'whole',
    });
    expect(screen.getByRole('grid')).toHaveClass('frame-whole');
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
