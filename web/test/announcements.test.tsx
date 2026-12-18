// @vitest-environment jsdom
/* What assistive technology is told, and where focus goes: a polite announcement when another case
   opens, a comment's text as its description, focus back to the control that opened a closed
   layer, and hover labels the pointer can move onto (WCAG 1.4.13). */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { caseNews } from '../src/features/review/ReviewLoop.js';
import { json, mockApi, resetStorage } from './helpers.js';
import { revision, sha } from './revision-fixture.js';

const REVIEW_PATH = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;
const comment = {
  id: 'c-home',
  at: '2026-12-13T03:00:00Z',
  by: 'local',
  revision: 'f'.repeat(32),
  shot: 'home-scarab-desktop',
  sha256: sha('a'),
  text: 'The title is cut off.',
  status: 'open',
};
const review = { version: 2, product: 'Scarab app', cases: { home: { comments: [comment] } } };

function open(path: string) {
  mockApi({
    'GET /api/v1/projects/scarab-app/revisions/latest': () => json(revision),
    [`GET ${REVIEW_PATH}`]: () => json(review, 200, { etag: '"v1"' }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  );
}

const key = (k: string) => act(() => void fireEvent.keyDown(document.body, { key: k }));
const caseStatus = () => within(screen.getByRole('navigation', { name: 'Cases' })).getByRole('status');

beforeEach(resetStorage);

describe('Announcements', () => {
  it('says the place and title of each case opened after the first', async () => {
    expect(caseNews(2, 10, 'Task inbox')).toBe('Case 2 of 10: Task inbox');
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    expect(caseStatus()).toHaveTextContent(/^$/);
    // Home page is last in the queue here (the others have problems): back one, then forward.
    key('k');
    await screen.findByRole('heading', { level: 1, name: /^Scarab app: (?!Home page)/ });
    expect(caseStatus()).toHaveTextContent(/^Case 2 of 3: \S/);
    key('j');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    expect(caseStatus()).toHaveTextContent(/^Case 3 of 3: Home page$/);
  });

  it('describes a comment by its text, so its name and text are read together', async () => {
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    key('t');
    const panel = await screen.findByRole('region', { name: 'Comments on Home page' });
    const item = within(panel).getByRole('listitem', { name: 'Comment 1, Open' });
    expect(item).toHaveAccessibleDescription('The title is cut off.');
  });
});

describe('Focus back', () => {
  it('returns focus to the control that opened All cases or the case details when Escape closes them', async () => {
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    const position = screen.getByRole('button', { name: /^Case \d+ \/ \d+, all cases$/ });
    position.focus();
    fireEvent.click(position);
    const list = await screen.findByRole('list', { name: 'Cases, in review order' });
    within(list).getAllByRole('button')[0]?.focus();
    key('Escape');
    expect(screen.queryByRole('list', { name: 'Cases, in review order' })).not.toBeInTheDocument();
    expect(position).toHaveFocus();
    const crumb = screen.getByRole('button', { name: /^home, / });
    crumb.focus();
    fireEvent.click(crumb);
    const details = await screen.findByRole('button', { name: 'Close' });
    details.focus();
    key('Escape');
    expect(crumb).toHaveFocus();
  });
});

describe('The hidden dock on a touch screen', () => {
  it('shows on the first touch without pressing the control under it; the next touch acts', async () => {
    localStorage.setItem('beetle-design.review.view', JSON.stringify({ dock: 'auto' }));
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    const zone = document.querySelector('.rv-dock-zone') as HTMLElement;
    expect(zone).toHaveClass('is-away');
    // The test has no style sheet: the hidden dock's opacity is what the CSS would give.
    const real = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      if (!(el as Element).matches('.rv-dock') || !zone.classList.contains('is-away')) return style;
      return new Proxy(style, { get: (target, key) => (key === 'opacity' ? '0' : Reflect.get(target, key)) });
    });
    const width = screen.getByRole('button', { name: 'Width' });
    fireEvent.pointerDown(width, { pointerType: 'touch' });
    fireEvent.click(width);
    expect(width).toHaveAttribute('aria-pressed', 'false');
    expect(zone).not.toHaveClass('is-away');
    fireEvent.pointerDown(width, { pointerType: 'touch' });
    fireEvent.click(width);
    expect(width).toHaveAttribute('aria-pressed', 'true');
    // A mouse is not held back: pointing near the dock has already shown it.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Fit' }), { pointerType: 'mouse' });
    fireEvent.click(screen.getByRole('button', { name: 'Fit' }));
    expect(screen.getByRole('button', { name: 'Fit' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Hover labels', () => {
  it('stay while the pointer moves onto them, and go once it leaves both', async () => {
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    const approve = screen.getByRole('button', { name: 'Approve' });
    vi.useFakeTimers();
    try {
      fireEvent.pointerOver(approve);
      act(() => void vi.advanceTimersByTime(500));
      const label = screen.getByRole('tooltip');
      // Across the gap and onto the label: it stays.
      fireEvent.pointerOut(approve, { relatedTarget: document.body });
      act(() => void vi.advanceTimersByTime(100));
      fireEvent.pointerOver(label);
      act(() => void vi.advanceTimersByTime(1000));
      expect(screen.getByRole('tooltip')).toHaveTextContent('Approve');
      // Off the label to elsewhere: it goes after the grace.
      fireEvent.pointerOut(label, { relatedTarget: document.body });
      act(() => void vi.advanceTimersByTime(1000));
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      // Escape dismisses a label without moving the pointer.
      fireEvent.pointerOver(approve);
      act(() => void vi.advanceTimersByTime(500));
      expect(screen.getByRole('tooltip')).toBeInTheDocument();
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
