// @vitest-environment jsdom
/* Placing a comment pin from the keyboard (viewer accessibility plan, follow-up 3): Place pin in the
   comment box, arrows to move, Shift for a longer step, Enter to place, Escape back to the box. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { clampPin, movePin, PIN_STEP, PIN_STEP_FINE, placeKey, startPoint } from '../src/features/review/pinPlace.js';
import { json, mockApi, resetStorage, type Handler } from './helpers.js';
import { revision } from './revision-fixture.js';

const REVIEW = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;
const empty = { version: 2, product: 'Scarab app', cases: {} };
const local = { kind: 'local', name: 'Owner', email: null, provider: null };
const viewer = { kind: 'viewer', name: 'Sam V.', email: 'sam@example.org', provider: 'identity.example.com' };
const sessionAs = (role: 'owner' | 'viewer') => ({
  csrf: 's'.repeat(43),
  expiresAt: '2026-12-14T08:00:00Z',
  access: role === 'viewer' ? 'network' : 'local',
  role,
  account: role === 'viewer' ? viewer : local,
});

function open(role: 'owner' | 'viewer', put?: Handler) {
  const spy = mockApi({
    'GET /api/v1/projects/scarab-app/revisions/latest': () => json(revision),
    [`GET ${REVIEW}`]: () => json(empty, 200, { etag: '"v0"' }),
    'GET /api/v1/session': () => json(sessionAs(role)),
    'GET /api/v1/auth/oidc': () => json({ provider: 'identity.example.com', sessionHours: 8, owned: true }),
    ...(put ? { [`PUT ${REVIEW}`]: put } : {}),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider
        router={createMemoryRouter(routes, {
          initialEntries: ['/projects/scarab-app/review?case=home&shot=home-scarab-desktop'],
        })}
      />
    </QueryClientProvider>,
  );
  return spy;
}

const press = (target: Element, key: string, shiftKey = false) =>
  act(() => void fireEvent.keyDown(target, { key, shiftKey }));
const status = () => document.querySelector('.rv-saved [role="status"]');

/** Opens the comment box with `c` and starts placing: the point has focus. */
async function startPlacing() {
  await screen.findByRole('button', { name: 'Comment on this screenshot' });
  press(document.body, 'c');
  const form = screen.getByRole('form', { name: 'New comment' });
  fireEvent.click(within(form).getByRole('button', { name: 'Place pin' }));
  const point = screen.getByRole('application', { name: 'Pin point' });
  expect(point).toHaveFocus();
  return { form, point };
}

beforeEach(resetStorage);

describe('the movable point', () => {
  const shot = { width: 1440, height: 900 };

  it('starts in the middle of the first screen, or on the pin already placed', () => {
    expect(startPoint(shot)).toEqual({ x: 720, y: 450 });
    expect(startPoint({ width: 390, height: 5000 })).toEqual({ x: 195, y: 450 });
    expect(startPoint(shot, { x: 12, y: 34 })).toEqual({ x: 12, y: 34 });
  });

  it('moves by a step, one pixel with Shift, and stays on the image', () => {
    expect(movePin({ x: 720, y: 450 }, 'ArrowRight', false, shot)).toEqual({ x: 720 + PIN_STEP, y: 450 });
    expect(movePin({ x: 720, y: 450 }, 'ArrowUp', true, shot)).toEqual({ x: 720, y: 450 - PIN_STEP_FINE });
    expect(PIN_STEP_FINE).toBe(1);
    expect(movePin({ x: 5, y: 3 }, 'ArrowLeft', false, shot)).toEqual({ x: 0, y: 3 });
    expect(movePin({ x: 5, y: 3 }, 'ArrowUp', false, shot)).toEqual({ x: 5, y: 0 });
    expect(movePin({ x: 5, y: 0 }, 'ArrowUp', true, shot)).toEqual({ x: 5, y: 0 });
    expect(movePin({ x: 1435, y: 895 }, 'ArrowRight', false, shot)).toEqual({ x: 1439, y: 895 });
    expect(movePin({ x: 1439, y: 895 }, 'ArrowRight', true, shot)).toEqual({ x: 1439, y: 895 });
    expect(movePin({ x: 1435, y: 895 }, 'ArrowDown', false, shot)).toEqual({ x: 1435, y: 899 });
    expect(movePin({ x: 1, y: 1 }, 'a', false, shot)).toBeUndefined();
    expect(clampPin({ x: 99_999, y: -4.4 }, { width: 20_000, height: 10 })).toEqual({ x: 16_384, y: 0 });
  });

  it('places with Enter and cancels with Escape', () => {
    expect(placeKey({ x: 1, y: 1 }, 'Enter', false, shot)).toEqual({ place: true });
    expect(placeKey({ x: 1, y: 1 }, 'Escape', false, shot)).toEqual({ cancel: true });
    expect(placeKey({ x: 1, y: 1 }, 'Tab', false, shot)).toBeUndefined();
  });
});

describe('Place pin in Review', () => {
  it('moves the point with the keyboard, says where it is, and saves the pin in image pixels', async () => {
    const spy = open('owner', () => json(empty, 200, { etag: '"v1"' }));
    const { form, point } = await startPlacing();
    expect(within(form).getByLabelText('Placing a pin…')).toBeInTheDocument();
    expect(status()).toHaveTextContent('Pin at 720, 450');
    expect(screen.getByText(/^Arrow keys move 10 px, Shift\+arrows 1 px/)).toBeInTheDocument();
    press(point, 'ArrowRight');
    press(point, 'ArrowRight');
    press(point, 'ArrowDown', true);
    press(point, 'ArrowLeft');
    expect(status()).toHaveTextContent('Pin at 730, 451');
    // The arrows moved the point, not the case (← and → are also previous and next case).
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Home page');
    press(point, 'Enter');
    const text = within(form).getByLabelText('Comment pinned at 730, 451');
    expect(text).toHaveFocus();
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
    expect(document.querySelector('.pin.is-draft')).toHaveStyle({ left: `${(730 / 1440) * 100}%` });
    fireEvent.change(text, { target: { value: 'Move the title.' } });
    fireEvent.submit(form);
    await screen.findByText('Comment saved.');
    const sent = spy.mock.calls.find(([, init]) => init?.method === 'PUT');
    const body = JSON.parse(String(sent?.[1]?.body)) as { cases: { home: { comments: { pin: unknown }[] } } };
    expect(body.cases.home.comments[0]?.pin).toEqual({ x: 730, y: 451 });
  });

  it('goes back to the comment box with Escape, without a pin, focus on Place pin', async () => {
    open('owner');
    const { form, point } = await startPlacing();
    press(point, 'ArrowUp');
    press(point, 'Escape');
    expect(screen.getByRole('form', { name: 'New comment' })).toBe(form);
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
    expect(within(form).getByLabelText('Comment on this shot')).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Place pin' })).toHaveFocus();
    expect(status()).toHaveTextContent('');
  });

  it('offers Place pin only where pins are placed: not in Swipe', async () => {
    localStorage.setItem('beetle-design.review.view', JSON.stringify({ compare: 'swipe' }));
    open('owner');
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    await screen.findByRole('slider');
    await screen.findByRole('button', { name: /^Comments/ });
    await waitFor(() => {
      press(document.body, 'c');
      expect(screen.getByRole('form', { name: 'New comment' })).toBeInTheDocument();
    });
    const form = screen.getByRole('form', { name: 'New comment' });
    expect(within(form).queryByRole('button', { name: 'Place pin' })).not.toBeInTheDocument();
    expect(form).toHaveTextContent('Pins go on Beside or Alone');
  });

  it('offers no comment box or Place pin to a Viewer', async () => {
    open('viewer');
    expect(await screen.findByText('Read only')).toBeInTheDocument();
    await screen.findByRole('heading', { level: 1, name: 'Scarab app: Home page' });
    expect(screen.queryByRole('button', { name: 'Comment on this screenshot' })).not.toBeInTheDocument();
    press(document.body, 'c');
    expect(await screen.findByText(/^Read only: the owner comments/)).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'New comment' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Place pin' })).not.toBeInTheDocument();
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
  });
});
