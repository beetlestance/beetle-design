// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { parseTip } from '../src/components/HoverLabel.js';
import { json, resetStorage } from './helpers.js';
import { revision } from './revision-fixture.js';

const REVISION_URL = '/api/v1/projects/scarab-app/revisions/latest';
const REVIEW_URL = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;
const PREFS = 'beetle-design.review.view';

function serve() {
  const answers: Record<string, () => Response> = {
    [REVISION_URL]: () => json(revision),
    [REVIEW_URL]: () =>
      new Response(JSON.stringify({ version: 2, product: 'Scarab app', cases: {} }), {
        headers: { 'content-type': 'application/json', etag: '"v0"' },
      }),
  };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const answer = answers[String(input)];
    if (!answer) throw new Error(`unexpected fetch ${String(input)}`);
    return answer();
  });
}

function open(path = '/projects/scarab-app/review') {
  serve();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  );
}

const key = (k: string) => act(() => void fireEvent.keyDown(document.body, { key: k }));
const prefs = () => JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Record<string, string>;

beforeEach(resetStorage);

describe('first-use guide', () => {
  it('opens once per browser on the first Review, five steps with Next and Back', async () => {
    localStorage.clear();
    open();
    const guide = await screen.findByRole('dialog', { name: 'Guide' });
    expect(localStorage.getItem('beetle-design.review.guide')).toBe('seen');
    const step = guide.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(step).toHaveTextContent('Step 1 of 5');
    expect(step).toHaveTextContent('Where you are');
    expect(within(guide).getByRole('button', { name: 'Next' })).toHaveFocus();
    // Only the part being explained stays undimmed, and the chrome under the guide is inert.
    expect(document.querySelector('.rv')).toHaveAttribute('data-guide', 'path');
    expect(document.querySelector('.rv-top')).toHaveAttribute('inert');
    expect(screen.getByRole('main', { hidden: true })).toHaveAttribute('inert');
    const titles = [];
    for (let i = 0; i < 4; i++) {
      fireEvent.click(within(guide).getByRole('button', { name: 'Next' }));
      titles.push(guide.querySelector('.guide-title')?.textContent);
    }
    expect(titles).toEqual(['What you are looking at', 'What to do next', 'The screenshot', 'How you see it']);
    expect(document.querySelector('.rv')).toHaveAttribute('data-guide', 'dock');
    fireEvent.click(within(guide).getByRole('button', { name: 'Back' }));
    expect(step).toHaveTextContent('Step 4 of 5');
    key('j');
    const start = within(guide).getByRole('button', { name: 'Start reviewing' });
    expect(start).toHaveFocus();
    fireEvent.click(start);
    expect(screen.queryByRole('dialog', { name: 'Guide' })).not.toBeInTheDocument();
    expect(document.querySelector('.rv-top')).not.toHaveAttribute('inert');
  });

  it('stays closed once seen; ? reopens it, its keys are the only ones, and Escape closes it', async () => {
    open();
    await screen.findByRole('heading', { name: 'Scarab app: Checkout error' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Help' });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Guide/ }));
    expect(await screen.findByRole('dialog', { name: 'Guide' })).toBeInTheDocument();
    key('l');
    expect(screen.queryByRole('list', { name: /^Cases/, hidden: true })).not.toBeInTheDocument();
    key('Escape');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    key('?');
    const guide = await screen.findByRole('dialog', { name: 'Guide' });
    fireEvent.click(within(guide).getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('guide on Matrix, Coverage and Findings', () => {
  it('opens from the pill at the screens step, inert behind it, and returns focus', async () => {
    open('/projects/scarab-app/review?view=matrix');
    await screen.findByRole('heading', { name: 'Scarab app: Matrix' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Help' });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Guide/ }));
    const guide = await screen.findByRole('dialog', { name: 'Guide' });
    const step = guide.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(step).toHaveTextContent('Step 2 of 5');
    expect(step).toHaveTextContent('What you are looking at');
    expect(document.querySelector('.rv')).toHaveAttribute('data-guide', 'tabs');
    expect(document.querySelector('.rv-top')).toHaveAttribute('inert');
    expect(screen.getByRole('main', { hidden: true })).toHaveAttribute('inert');
    expect(within(guide).getByRole('button', { name: 'Next' })).toHaveFocus();
    // Screen keys wait while the guide is open.
    key('3');
    expect(screen.getByRole('heading', { name: 'Scarab app: Matrix', hidden: true })).toBeInTheDocument();
    key('j');
    expect(step).toHaveTextContent('What to do next');
    expect(step).toHaveTextContent('On the Review screen.');
    key('j');
    key('j');
    expect(within(guide).getByRole('button', { name: 'Back to Matrix' })).toHaveFocus();
    expect(within(guide).queryByRole('button', { name: 'Start reviewing' })).toBeNull();
    key('Escape');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('.rv-top')).not.toHaveAttribute('inert');
    expect(button).toHaveFocus();
  });

  it('opens on ? from Coverage and Findings, never by itself', async () => {
    localStorage.clear();
    open('/projects/scarab-app/review?view=findings');
    await screen.findByRole('heading', { name: /^Scarab app: Findings/ });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    key('?');
    const guide = await screen.findByRole('dialog', { name: 'Guide' });
    expect(guide).toHaveTextContent('Step 2 of 5');
    fireEvent.click(within(guide).getByRole('button', { name: 'Back' }));
    expect(guide).toHaveTextContent('Where you are');
    expect(guide).not.toHaveTextContent('On the Review screen.');
    key('?');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    key('3');
    await screen.findByRole('heading', { name: /^Scarab app: Coverage/ });
    key('?');
    expect(await screen.findByRole('dialog', { name: 'Guide' })).toHaveTextContent('Step 2 of 5');
  });
});

describe('dock pin', () => {
  it('p unpins and pins the dock, and the choice is remembered', async () => {
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('img', { name: /Scarab, Desktop/ });
    const pin = screen.getByRole('button', { name: 'Pin the dock' });
    expect(pin).toHaveAttribute('aria-pressed', 'true');
    const zone = () => document.querySelector('.rv-dock-zone');
    expect(zone()).not.toHaveClass('is-away');
    vi.useFakeTimers();
    try {
      key('p');
      expect(prefs()).toMatchObject({ dock: 'auto' });
      expect(pin).toHaveAttribute('aria-pressed', 'false');
      // The key shows the dock for a moment, then it hides and leaves its handle.
      expect(zone()).not.toHaveClass('is-away');
      act(() => void vi.advanceTimersByTime(2000));
      expect(zone()).toHaveClass('is-away');
    } finally {
      vi.useRealTimers();
    }
    fireEvent.click(pin);
    expect(prefs()).toMatchObject({ dock: 'pinned' });
    expect(zone()).not.toHaveClass('is-away');
  });
});

describe('queue order', () => {
  it('switches All cases to section order in the queue sheet, and remembers it', async () => {
    open();
    await screen.findByRole('heading', { name: 'Scarab app: Checkout error' });
    key('l');
    const order = await screen.findByRole('group', { name: 'Order' });
    expect(within(order).getByRole('button', { name: 'Problems first' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(order).getByRole('button', { name: 'Section order' }));
    const list = await screen.findByRole('list', { name: 'Cases, in section order' });
    const ids = within(list)
      .getAllByRole('button')
      .map((b) => b.querySelector('.qi-id')?.textContent);
    expect(ids).toEqual(['home', 'checkout-error', 'upgrade']);
    expect([...list.querySelectorAll('.q-group span:first-child')].map((s) => s.textContent)).toEqual([
      'Home',
      'Checkout',
    ]);
    expect(prefs()).toMatchObject({ order: 'section' });
    expect(screen.getByRole('button', { name: 'Case 2 / 3, all cases' })).toBeInTheDocument();
  });
});

describe('hover labels', () => {
  it('reads "Label (keys): hint"', () => {
    expect(parseTip('Previous case (k or ←)')).toEqual({ label: 'Previous case', keys: ['k', '←'], hint: undefined });
    expect(parseTip('Request changes (r): needs a comment')).toEqual({
      label: 'Request changes',
      keys: ['r'],
      hint: 'needs a comment',
    });
    expect(parseTip('Review: one case at a time (1)')).toEqual({
      label: 'Review: one case at a time',
      keys: ['1'],
      hint: undefined,
    });
    expect(parseTip('All projects')).toEqual({ label: 'All projects', keys: [], hint: undefined });
  });

  it('shows the label with key caps on keyboard focus and after a rest under the pointer', async () => {
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('img', { name: /Scarab, Desktop/ });
    const previous = screen.getByRole('button', { name: 'Previous case' });
    expect(previous).toHaveAttribute('aria-keyshortcuts', 'k ArrowLeft');
    expect(previous).not.toHaveAttribute('title');
    fireEvent.focusIn(previous);
    const label = screen.getByRole('tooltip');
    expect(label).toHaveTextContent('Previous case');
    expect([...label.querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['k', '←']);
    expect(previous).toHaveAccessibleDescription(/Previous case/);
    fireEvent.focusOut(previous);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    vi.useFakeTimers();
    try {
      fireEvent.pointerOver(screen.getByRole('button', { name: 'Approve' }));
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(500));
      expect(screen.getByRole('tooltip')).toHaveTextContent('Approve');
    } finally {
      vi.useRealTimers();
    }
  });
});
