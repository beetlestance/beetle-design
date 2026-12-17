// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { gestureStep, PINCH_WHEEL, wheelStep } from '../src/features/review/matrix/scale.js';
import {
  anchorOf,
  anchorShift,
  clampZoom,
  stepZoom,
  wheelDelta,
  wheelZoom,
  zoomPercent,
  ZOOM_MAX,
  ZOOM_MIN,
} from '../src/features/review/zoom.js';
import { resetStorage } from './helpers.js';
import { revision } from './revision-fixture.js';
import { revisionOf } from './matrix-fixture.js';

describe('zoom maths', () => {
  it('keeps the factor between 10 % and 800 %', () => {
    expect(clampZoom(0.01)).toBe(ZOOM_MIN);
    expect(clampZoom(20)).toBe(ZOOM_MAX);
    expect(clampZoom(1.75)).toBe(1.75);
    expect(clampZoom(Number.NaN)).toBe(1);
    expect(wheelZoom(7.9, -50)).toBe(8);
    expect(wheelZoom(0.11, 50)).toBe(0.1);
  });

  it('zooms in on a pinch out (negative delta) and out on a pinch in, by the same factor', () => {
    const k = wheelZoom(1, -20);
    expect(k).toBeCloseTo(Math.exp(0.2));
    expect(wheelZoom(k, 20)).toBeCloseTo(1);
  });

  it('caps one wheel event and reads lines and pages as pixels', () => {
    expect(wheelDelta(-3, 0)).toBe(-3);
    expect(wheelDelta(-300, 0)).toBe(-50);
    expect(wheelDelta(1, 1)).toBe(16);
    expect(wheelDelta(-1, 2)).toBe(-50);
  });

  it('steps through the fixed factors from wherever it is', () => {
    expect(stepZoom(1, 1)).toBe(1.5);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(0.62, 1)).toBe(0.75);
    expect(stepZoom(0.62, -1)).toBe(0.5);
    expect(stepZoom(8, 1)).toBe(8);
    expect(stepZoom(0.1, -1)).toBe(0.1);
    expect(zoomPercent(1.754)).toBe('175%');
  });

  it('scrolls so the image point under the pointer stays under it', () => {
    // A 1000 × 500 image at (100, 50); the pointer at (350, 175) is a quarter across, a quarter down.
    const anchor = anchorOf(350, 175, { left: 100, top: 50, width: 1000, height: 500 });
    expect(anchor).toMatchObject({ fx: 0.25, fy: 0.25 });
    // Doubled, still at (100, 50): that point is now at (600, 300), so scroll 250 right and 125 down.
    expect(anchorShift(anchor, { left: 100, top: 50, width: 2000, height: 1000 })).toEqual({ dx: 250, dy: 125 });
    // Unchanged size: no scroll.
    expect(anchorShift(anchor, { left: 100, top: 50, width: 1000, height: 500 })).toEqual({ dx: 0, dy: 0 });
  });
});

describe('Matrix pinch steps', () => {
  it('gathers wheel delta and moves one step each time it passes the threshold', () => {
    let at = { sum: 0, step: 0 as -1 | 0 | 1 };
    const steps: number[] = [];
    for (const delta of [-20, -20, -20, -20, -20, -20]) {
      at = wheelStep(at.sum, delta);
      steps.push(at.step);
    }
    expect(steps).toEqual([0, 0, 1, 0, 0, 1]);
    expect(wheelStep(0, PINCH_WHEEL).step).toBe(-1);
    // A long pinch never jumps: one event over the threshold is still one step.
    expect(wheelStep(0, -5 * PINCH_WHEEL)).toEqual({ sum: 0, step: 1 });
  });

  it('moves one step per 20 % of Safari pinch scale since the last step', () => {
    expect(gestureStep(1, 1.1)).toEqual({ base: 1, step: 0 });
    expect(gestureStep(1, 1.25)).toEqual({ base: 1.25, step: 1 });
    expect(gestureStep(1.25, 1.4)).toEqual({ base: 1.25, step: 0 });
    expect(gestureStep(1, 0.8)).toEqual({ base: 0.8, step: -1 });
  });
});

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

function open(path: string, answers: Record<string, () => Response>) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const answer = answers[String(input)];
    if (!answer) throw new Error(`unexpected fetch ${String(input)}`);
    return answer();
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

/** Ctrl + wheel, as Chrome and Firefox send a trackpad pinch; true when the page would zoom. */
function pinch(target: Element, deltaY: number, at = { clientX: 460, clientY: 325 }) {
  const event = new WheelEvent('wheel', { ctrlKey: true, deltaY, bubbles: true, cancelable: true, ...at });
  act(() => void target.dispatchEvent(event));
  return !event.defaultPrevented;
}

const key = (k: string, code = '', shiftKey = false) =>
  act(() => void fireEvent.keyDown(document.body, { key: k, code, shiftKey }));

beforeEach(resetStorage);

describe('Review: zoom on the artboard', () => {
  beforeEach(() => {
    // Every image box is drawn 720 px wide at (100, 100): half of the 1440 px screenshot.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 100, y: 100, width: 720, height: 450 }),
    );
  });

  it('zooms only the screenshot on a pinch; the dock shows the percentage; 0, Shift+0 and + work', async () => {
    const review = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;
    const router = open('/projects/scarab-app/review?case=home', {
      '/api/v1/projects/scarab-app/revisions/latest': () => json(revision),
      [review]: () => json({ version: 2, product: 'Scarab app', cases: {} }),
    });
    const image = await screen.findByRole('img', { name: 'Screenshot of Home page: Scarab, Desktop' });
    const size = screen.getByRole('group', { name: 'Size' });
    const pressed = () => within(size).queryAllByRole('button', { pressed: true });
    expect(pressed()).toHaveLength(1);

    // From Fit at 50 %: a pinch out zooms in, and the page does not zoom.
    expect(pinch(image, -50)).toBe(false);
    expect(within(size).getByRole('status')).toHaveTextContent(`${Math.round(50 * Math.exp(0.5))}%`);
    expect(pressed()).toHaveLength(0);
    expect(document.querySelector('.rv.is-zoomed')).not.toBeNull();

    // Over the bars the page does not zoom either, and neither does the screenshot.
    expect(pinch(screen.getByRole('navigation', { name: 'Path' }), -50)).toBe(false);
    expect(within(size).getByRole('status')).toHaveTextContent('82%');

    // A plain two-finger scroll is left to the browser: it pans.
    const scroll = new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true });
    act(() => void image.dispatchEvent(scroll));
    expect(scroll.defaultPrevented).toBe(false);

    key('0', 'Digit0');
    expect(within(size).queryByRole('status')).toBeNull();
    expect(within(size).getByRole('button', { name: 'Fit' })).toHaveAttribute('aria-pressed', 'true');
    key('+');
    expect(within(size).getByRole('status')).toHaveTextContent('75%');
    key('-');
    expect(within(size).getByRole('status')).toHaveTextContent('50%');
    key(')', 'Digit0', true);
    expect(within(size).getByRole('button', { name: '1:1' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(size).queryByRole('status')).toBeNull();
    // A free zoom is not remembered; the size is.
    expect(JSON.parse(localStorage.getItem('beetle-design.review.view') ?? '{}')).toMatchObject({ size: 'actual' });
    // Another case opens at the stored size.
    pinch(image, -50);
    expect(within(size).getByRole('status')).toBeInTheDocument();
    key('k');
    expect(new URLSearchParams(router.state.location.search).get('case')).not.toBe('home');
    expect(document.querySelector('.rv.is-zoomed')).toBeNull();
    expect(screen.queryByText('82%')).toBeNull();
  });
});

describe('Matrix: pinch', () => {
  it('steps the thumbnails like + once the pinch passes the threshold, and never zooms the page', async () => {
    open('/projects/big-app/review?view=matrix', {
      '/api/v1/projects/big-app/revisions/latest': () => json(revisionOf(30)),
    });
    const grid = await screen.findByRole('grid');
    const fit = screen.getByRole('button', { name: 'Fit' });
    expect(fit).toHaveAttribute('aria-pressed', 'true');
    expect(pinch(grid, -30)).toBe(false);
    expect(fit).toHaveAttribute('aria-pressed', 'true');
    expect(pinch(grid, -30)).toBe(false);
    expect(fit).toHaveAttribute('aria-pressed', 'false');
    const pinched = JSON.parse(localStorage.getItem('beetle-design.review.view') ?? '{}').scale;
    fireEvent.click(fit);
    fireEvent.click(screen.getByRole('button', { name: 'Larger thumbnails' }));
    expect(JSON.parse(localStorage.getItem('beetle-design.review.view') ?? '{}').scale).toBe(pinched);
  });
});
