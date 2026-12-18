// @vitest-environment jsdom
/* Comment links (comment links plan): the link's format, Copy link with and without the clipboard,
   a link that opens on one comment, a link to a comment the case does not have, and a Viewer. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { commentLink, linkedComment, LINK_COPIED, UNKNOWN_COMMENT } from '../src/features/review/commentLink.js';
import { json, mockApi, resetStorage } from './helpers.js';
import { revision, sha } from './revision-fixture.js';

const CURRENT = 'f'.repeat(32);
const REVIEW = `/api/v1/projects/scarab-app/revisions/${CURRENT}/review.json`;
const sessionOf = (role: string) => ({
  csrf: 's'.repeat(43),
  expiresAt: '2026-12-14T08:00:00Z',
  access: role === 'viewer' ? 'network' : 'local',
  role,
  account:
    role === 'viewer'
      ? { kind: 'viewer', name: 'Viewer One', email: 'viewer@example.org', provider: 'identity.example.com' }
      : { kind: 'local', name: 'Owner', email: null, provider: null },
});

const comment = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  at: '2026-12-13T03:00:00Z',
  by: 'admin',
  revision: CURRENT,
  shot: 'home-scarab-desktop',
  sha256: sha('a'),
  pin: { x: 720, y: 450 },
  text: `Synthetic comment ${id}.`,
  status,
  ...extra,
});
const resolution = { resolution: { revision: CURRENT, note: 'Done.' } };
const stored = {
  version: 2,
  product: 'Scarab app',
  people: { admin: { name: 'Ada Owner', kind: 'owner' } },
  cases: {
    home: {
      comments: [
        comment('c-open', 'open'),
        comment('agent:fix.2', 'fixed', resolution),
        comment('c-resolved', 'resolved', { ...resolution, pin: { x: 100, y: 100 } }),
      ],
    },
  },
};

function open(path: string, role = 'owner') {
  mockApi({
    'GET /api/v1/projects/scarab-app/revisions/latest': () => json(revision),
    [`GET /api/v1/projects/scarab-app/revisions/${CURRENT}`]: () => json(revision),
    [`GET ${REVIEW}`]: () => json(stored, 200, { etag: '"v1"' }),
    'GET /api/v1/session': () => json(sessionOf(role)),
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

const panel = () => screen.findByRole('region', { name: 'Comments on Home page' });
const setClipboard = (writeText: (() => Promise<void>) | undefined) =>
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });
const linkTo = (id: string) =>
  `${window.location.origin}/projects/scarab-app/review?revision=${CURRENT}&case=home&shot=home-scarab-desktop&comment=${encodeURIComponent(id)}`;

beforeEach(resetStorage);
afterEach(() => setClipboard(undefined));

describe('comment link format', () => {
  it('adds comment=<id>, URL-encoded, to Review’s link', () => {
    const link = commentLink('https://design.example.com', {
      project: 'app one',
      revision: 'r1',
      caseId: 'sign in',
      shot: 'light:inbox',
      comment: 'agent:fix.2',
    });
    expect(link).toBe(
      'https://design.example.com/projects/app%20one/review?revision=r1&case=sign+in&shot=light%3Ainbox&comment=agent%3Afix.2',
    );
    const noShot = commentLink('https://x.example', { project: 'p', revision: 'r', caseId: 'c', comment: 'c-1' });
    expect(noShot).toBe('https://x.example/projects/p/review?revision=r&case=c&comment=c-1');
  });

  it('reads the comment back from a link, decoded, and nothing when it names none', () => {
    expect(linkedComment(new URL(linkTo('agent:fix.2')).searchParams)).toBe('agent:fix.2');
    expect(linkedComment(new URLSearchParams('case=home'))).toBeUndefined();
    expect(linkedComment(new URLSearchParams('case=home&comment='))).toBeUndefined();
    expect(linkedComment(new URLSearchParams(`comment=${'x'.repeat(500)}`))).toHaveLength(201);
  });
});

describe('Copy link', () => {
  it('writes the comment’s link to the clipboard and says so', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard(writeText);
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    fireEvent.click(await screen.findByRole('button', { name: /^Comments/ }));
    const button = within(await panel()).getByRole('button', { name: 'Copy link to comment 2' });
    expect(button).toHaveAttribute('data-tip', 'Copy link');
    fireEvent.click(button);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(linkTo('agent:fix.2')));
    expect(await screen.findByText(LINK_COPIED)).toHaveAttribute('role', 'status');
  });

  it('shows the link in a read-only field, selected, where the clipboard refuses', async () => {
    setClipboard(() => Promise.reject(new Error('denied')));
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    fireEvent.click(await screen.findByRole('button', { name: /^Comments/ }));
    fireEvent.click(within(await panel()).getByRole('button', { name: 'Copy link to comment 1' }));
    const field = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Copy the link' });
    expect(field).toHaveValue(linkTo('c-open'));
    expect(field).toHaveAttribute('readonly');
    expect(field).toHaveFocus();
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, linkTo('c-open').length]);
    expect(screen.queryByText(LINK_COPIED)).not.toBeInTheDocument();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Copy the link' })).not.toBeInTheDocument();
  });

  it('shows the field too where there is no clipboard at all', async () => {
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    fireEvent.click(await screen.findByRole('button', { name: /^Comments/ }));
    fireEvent.click(within(await panel()).getByRole('button', { name: 'Copy link to comment 3' }));
    expect(await screen.findByRole('textbox', { name: 'Copy the link' })).toHaveValue(linkTo('c-resolved'));
  });
});

describe('Opening a comment link', () => {
  it('opens the panel on the comment, focused and outlined, and marks its pin', async () => {
    open(`/projects/scarab-app/review?case=home&shot=home-scarab-desktop&comment=${encodeURIComponent('agent:fix.2')}`);
    const shown = await panel();
    const target = within(shown).getByRole('listitem', { name: 'Comment 2, Fixed' });
    await waitFor(() => expect(target).toHaveFocus());
    expect(target).toHaveClass('is-linked');
    expect(within(shown).getByRole('listitem', { name: 'Comment 1, Open' })).not.toHaveClass('is-linked');
    const pins = [...document.querySelectorAll('.pin')];
    expect(pins.filter((p) => p.classList.contains('is-linked')).map((p) => p.textContent)).toEqual(['2']);
    expect(screen.queryByText(UNKNOWN_COMMENT)).not.toBeInTheDocument();
  });

  it('opens a resolved comment the same way', async () => {
    open('/projects/scarab-app/review?case=home&comment=c-resolved');
    const target = within(await panel()).getByRole('listitem', { name: 'Comment 3, Resolved' });
    await waitFor(() => expect(target).toHaveFocus());
    expect(target).toHaveClass('is-linked');
  });

  it('drops the mark when the reviewer moves to another case', async () => {
    const router = open('/projects/scarab-app/review?case=home&comment=c-open');
    await waitFor(() => expect(document.querySelector('.cm.is-linked')).not.toBeNull());
    act(() => void fireEvent.keyDown(document.body, { key: 'j' }));
    await waitFor(() => expect(router.state.location.search).not.toContain('comment='));
  });

  it('opens the case as usual and says so when the comment is not in the review', async () => {
    open('/projects/scarab-app/review?case=home&comment=c-gone');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    expect(await screen.findByText(UNKNOWN_COMMENT)).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('region', { name: 'Comments on Home page' })).not.toBeInTheDocument();
    expect(document.querySelector('.pin.is-linked')).toBeNull();
  });

  it('keeps the unknown-case card when the case is missing', async () => {
    open('/projects/scarab-app/review?case=no-such-case&comment=c-open');
    expect(await screen.findByRole('heading', { name: /No case .no-such-case. in this revision/ })).toBeVisible();
    expect(screen.queryByText(UNKNOWN_COMMENT)).not.toBeInTheDocument();
  });

  it('gives a Viewer the same, read only, with Copy link', async () => {
    open('/projects/scarab-app/review?case=home&comment=agent%3Afix.2', 'viewer');
    const shown = await panel();
    const target = within(shown).getByRole('listitem', { name: 'Comment 2, Fixed' });
    await waitFor(() => expect(target).toHaveFocus());
    expect(within(shown).queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
    expect(within(shown).getByRole('button', { name: 'Copy link to comment 2' })).toBeEnabled();
  });
});
