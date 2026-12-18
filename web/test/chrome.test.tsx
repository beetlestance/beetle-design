// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { viewportIcon } from '../src/components/Icon.js';
import { THEME_KEY } from '../src/components/Theme.js';
import { json, mockApi, noActivity, renderHome, resetStorage, textWithoutLabel } from './helpers.js';
import { revision } from './revision-fixture.js';

const REVIEW_URL = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;

function openReview(path: string) {
  mockApi({
    'GET /api/v1/projects/scarab-app/revisions/latest': () => json(revision),
    [`GET ${REVIEW_URL}`]: () => json({ version: 2, product: 'Scarab app', cases: {} }, 200, { etag: '"v0"' }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetStorage();
  delete document.documentElement.dataset.theme;
});

describe('The theme', () => {
  it('follows the system until the reviewer chooses, then keeps the choice in this browser', async () => {
    mockApi({ 'GET /api/v1/projects': () => json({ projects: [] }), 'GET /api/v1/activity': noActivity });
    renderHome();
    // jsdom has no light system theme: dark until chosen.
    const toLight = await screen.findByRole('button', { name: 'Switch to light theme' });
    expect(document.documentElement.dataset.theme).toBeUndefined();
    fireEvent.click(toLight);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('sits in the middle pill with the screens and the guide', async () => {
    document.documentElement.dataset.theme = 'light';
    openReview('/projects/scarab-app/review?case=home');
    await screen.findByRole('img', { name: 'Screenshot of Home page: Scarab, Desktop' });
    const pill = screen.getByRole('tablist', { name: 'Screens' }).parentElement as HTMLElement;
    expect(within(pill).getByRole('tab', { name: 'Review' })).toHaveAttribute('aria-selected', 'true');
    expect(within(pill).getByRole('button', { name: 'Switch to dark theme' })).toBeInTheDocument();
    const help = within(pill).getByRole('button', { name: 'Help' });
    expect(help).toHaveAttribute('aria-haspopup', 'menu');
    expect(help.querySelector('svg')).not.toBeNull();
  });
});

describe('The Review dock', () => {
  it('shows viewports, comparison, Fit, Width and Focus as named icons, skins and 1:1 as text', async () => {
    openReview('/projects/scarab-app/review?case=home');
    await screen.findByRole('img', { name: 'Screenshot of Home page: Scarab, Desktop' });
    const dock = screen.getByRole('group', { name: 'View' });
    const named = (name: string) => within(dock).getByRole('button', { name });
    for (const name of ['Desktop', 'Phone', 'With board', 'Alone', 'Both skins', 'Fit', 'Width', 'Focus']) {
      expect(textWithoutLabel(named(name))).toBe('');
      expect(named(name).querySelector('svg')).not.toBeNull();
    }
    expect(named('Desktop')).toHaveAttribute('data-tip', 'Desktop (v)');
    expect(named('Focus')).toHaveAttribute('aria-keyshortcuts', 'f');
    expect(named('Scarab')).toHaveTextContent('Scarab');
    expect(named('1:1')).toHaveTextContent('1:1');
    expect(within(dock).getByRole('group', { name: 'Viewport (v)' })).toHaveClass('tray');
  });

  it('picks a viewport icon from its width', () => {
    expect([390, 500, 501, 1100, 1440, 1920, 2560].map(viewportIcon)).toEqual([
      'phone',
      'phone',
      'tablet',
      'tablet',
      'desktop',
      'desktop',
      'wide',
    ]);
  });
});

describe('The path', () => {
  it('starts with the house icon for All projects, not the mark', async () => {
    openReview('/projects/scarab-app/review?case=home');
    const path = await screen.findByRole('navigation', { name: 'Path' });
    const home = within(path).getByRole('link', { name: 'All projects' });
    expect(home).toHaveAttribute('href', '/');
    expect(home.querySelector('.mark')).toBeNull();
  });
});
