// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import {
  ariaKey,
  checkRemap,
  DEFAULT_SETTINGS,
  keyCaps,
  parseSettings,
  resolvePress,
  SHORTCUTS,
  type Press,
  type ShortcutSettings,
} from '../src/components/shortcuts.js';
import {
  labelsOn,
  LABELS_KEY,
  saveShortcuts,
  setLabels,
  shortcutSettings,
  SHORTCUTS_KEY,
} from '../src/components/settings.js';
import { json, resetStorage } from './helpers.js';
import { revision } from './revision-fixture.js';

const press = (key: string, more: Partial<Press> = {}): Press => ({
  key,
  code: /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : '',
  altKey: false,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  ...more,
});
const settings = (change: Partial<ShortcutSettings>): ShortcutSettings => ({ ...DEFAULT_SETTINGS, ...change });

describe('shortcut settings', () => {
  it('has one owner for every key by default', () => {
    const keys = SHORTCUTS.flatMap((s) => s.keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(SHORTCUTS.find((s) => s.id === 'changes')?.keys).toEqual(['r']);
  });

  it('checks stored settings like any input', () => {
    expect(parseSettings('nonsense')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(
      parseSettings({
        single: false,
        off: ['next', 'nope', 3, 'next'],
        keys: { approve: 'x', screens: 'q', comment: '!' },
      }),
    ).toEqual({ single: false, off: ['next'], keys: { approve: 'x' } });
    // Two shortcuts on one key: every change of key is dropped.
    expect(parseSettings({ keys: { approve: 't' } }).keys).toEqual({});
    // A consistent swap is kept.
    expect(parseSettings({ keys: { next: 'k', previous: 'j' } }).keys).toEqual({ next: 'k', previous: 'j' });
  });

  it('refuses a key another shortcut has, or one that is not a letter', () => {
    expect(checkRemap('approve', 't', DEFAULT_SETTINGS)).toEqual({
      ok: false,
      reason: 't is used by Comments; choose another.',
    });
    expect(checkRemap('approve', '1', DEFAULT_SETTINGS)).toEqual({ ok: false, reason: 'Use a letter, a to z.' });
    expect(checkRemap('approve', 'x', DEFAULT_SETTINGS)).toEqual({ ok: true });
    expect(checkRemap('approve', 'a', DEFAULT_SETTINGS)).toEqual({ ok: true });
    // A changed key frees the old one.
    expect(checkRemap('approve', 't', settings({ keys: { comments: 'm' } }))).toEqual({ ok: true });
  });
});

describe('key presses', () => {
  it('names the default action, following a changed key and leaving the old one free', () => {
    expect(resolvePress(press('j'), DEFAULT_SETTINGS)).toEqual(['j']);
    const moved = settings({ keys: { approve: 'x' } });
    expect(resolvePress(press('x'), moved)).toEqual(['a']);
    expect(resolvePress(press('a'), moved)).toEqual([]);
    expect(resolvePress(press('J', { shiftKey: true }), DEFAULT_SETTINGS)).toEqual([]);
  });

  it('turns one shortcut or all of them off; arrows and Escape stay', () => {
    expect(resolvePress(press('j'), settings({ off: ['next'] }))).toEqual([]);
    const off = settings({ single: false });
    for (const key of ['j', '1', '?', '+']) expect(resolvePress(press(key), off)).toEqual([]);
    expect(resolvePress(press('ArrowRight'), off)).toEqual(['j']);
    expect(resolvePress(press('Escape'), off)).toEqual(['Escape']);
  });

  it('takes Alt+Shift+key by its place while single keys are off, whatever it types (a Mac)', () => {
    const off = settings({ single: false });
    const alt = { altKey: true, shiftKey: true };
    expect(resolvePress(press('Ô', { ...alt, code: 'KeyJ' }), off)).toEqual(['j']);
    expect(resolvePress(press('Ò', { ...alt, code: 'KeyL' }), off)).toEqual(['l']);
    expect(resolvePress(press('⁄', { ...alt, code: 'Digit2' }), off)).toEqual(['2']);
    expect(resolvePress(press('¿', { ...alt, code: 'Slash' }), off)).toEqual(['?', '/']);
    expect(resolvePress(press('±', { ...alt, code: 'Equal' }), off)).toEqual(['+', '=']);
    expect(
      resolvePress(press('Ç', { ...alt, code: 'KeyX' }), settings({ single: false, keys: { approve: 'x' } })),
    ).toEqual(['a']);
    // Not with single keys on, not with Alt alone, never with Ctrl or ⌘.
    expect(resolvePress(press('Ô', { ...alt, code: 'KeyJ' }), DEFAULT_SETTINGS)).toEqual([]);
    expect(resolvePress(press('∆', { altKey: true, code: 'KeyJ' }), off)).toEqual([]);
    expect(resolvePress(press('j', { ...alt, ctrlKey: true, code: 'KeyJ' }), off)).toEqual([]);
    expect(resolvePress(press('j', { ...alt, code: 'KeyJ' }), settings({ single: false, off: ['next'] }))).toEqual([]);
  });

  it('keeps the 0 key by its place: 0 fits, Shift+0 is 1:1', () => {
    expect(resolvePress(press('0', { code: 'Digit0' }), DEFAULT_SETTINGS)).toEqual(['0']);
    expect(resolvePress(press('=', { code: 'Digit0', shiftKey: true }), DEFAULT_SETTINGS)).toEqual(['Shift+0']);
  });

  it('shows keys as they are pressed now', () => {
    expect(keyCaps('a', settings({ keys: { approve: 'x' } }))).toEqual(['x']);
    expect(keyCaps('a', settings({ single: false }))).toEqual(['Alt', 'Shift', 'a']);
    expect(keyCaps('a', settings({ off: ['approve'] }))).toBeUndefined();
    expect(keyCaps('Shift+0', settings({ single: false }))).toBeUndefined();
    expect(keyCaps('←', settings({ single: false }))).toEqual(['←']);
    expect(ariaKey('a', settings({ single: false }))).toBe('Alt+Shift+A');
    expect(ariaKey('t', DEFAULT_SETTINGS)).toBe('t');
  });
});

describe('stored in this browser', () => {
  beforeEach(resetStorage);

  it('saves and reads the shortcuts, and falls back to the defaults on a bad value', () => {
    expect(shortcutSettings()).toEqual(DEFAULT_SETTINGS);
    saveShortcuts(settings({ single: false, keys: { approve: 'x' } }));
    expect(JSON.parse(localStorage.getItem(SHORTCUTS_KEY) ?? '')).toMatchObject({ single: false });
    expect(shortcutSettings()).toEqual(settings({ single: false, keys: { approve: 'x' } }));
    localStorage.setItem(SHORTCUTS_KEY, '{not json');
    expect(shortcutSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves Show labels', () => {
    expect(labelsOn()).toBe(false);
    setLabels(true);
    expect(localStorage.getItem(LABELS_KEY)).toBe('on');
    expect(labelsOn()).toBe(true);
    setLabels(false);
    expect(labelsOn()).toBe(false);
  });
});

const REVISION_URL = '/api/v1/projects/scarab-app/revisions/latest';
const REVIEW_URL = `/api/v1/projects/scarab-app/revisions/${'f'.repeat(32)}/review.json`;

function open(path = '/projects/scarab-app/review') {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    if (String(input) === REVISION_URL) return json(revision);
    if (String(input) === REVIEW_URL)
      return new Response(JSON.stringify({ version: 2, product: 'Scarab app', cases: {} }), {
        headers: { 'content-type': 'application/json', etag: '"v0"' },
      });
    throw new Error(`unexpected fetch ${String(input)}`);
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </QueryClientProvider>,
  );
}

const key = (k: string, more: Record<string, unknown> = {}, on: Element = document.body) =>
  act(() => void fireEvent.keyDown(on, { key: k, ...more }));
const list = () => screen.queryByRole('list', { name: /^Cases/ });

async function openMenu() {
  await screen.findByRole('heading', { level: 1, name: /^Scarab app: (Checkout error|Home page)$/ });
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  return screen.findByRole('menu', { name: 'Help' });
}

async function openShortcuts() {
  fireEvent.click(within(await openMenu()).getByRole('menuitem', { name: 'Keyboard shortcuts' }));
  return screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
}

describe('Help menu', () => {
  beforeEach(resetStorage);

  it('holds the guide, keyboard shortcuts and Show labels; ? still opens the guide', async () => {
    open();
    const menu = await openMenu();
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual(['Guide?', 'Keyboard shortcuts']);
    expect(within(menu).getByRole('menuitem', { name: 'Guide' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Help' })).toHaveFocus();
    key('?');
    expect(await screen.findByRole('dialog', { name: 'Guide' })).toBeInTheDocument();
  });

  it('Show labels puts a name under each icon, and is kept in this browser', async () => {
    const view = open('/projects/scarab-app/review?case=home');
    const menu = await openMenu();
    const labels = within(menu).getByRole('menuitemcheckbox', { name: 'Show labels' });
    expect(labels).toHaveAttribute('aria-checked', 'false');
    expect(labels).toHaveAccessibleDescription('A name under every icon. Kept in this browser.');
    expect(document.documentElement).not.toHaveAttribute('data-labels');
    fireEvent.click(labels);
    expect(labels).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement).toHaveAttribute('data-labels', 'on');
    expect(localStorage.getItem(LABELS_KEY)).toBe('on');
    const shown = [...document.querySelectorAll('.short-label')].map((l) => l.textContent);
    for (const name of ['Projects', 'Compare', 'Theme', 'Help', 'Comments', 'Previous', 'Next', 'Changes', 'Approve'])
      expect(shown).toContain(name);
    for (const name of ['Desktop', 'Fit', 'Width', 'Actual', 'Surround', 'Focus', 'Pin']) expect(shown).toContain(name);
    // The names are for sight: each control's accessible name stays as it was.
    expect(screen.getByRole('button', { name: 'Previous case' })).toBeInTheDocument();
    expect(document.querySelector('.short-label')).toHaveAttribute('aria-hidden', 'true');
    view.unmount();
    expect(document.documentElement).not.toHaveAttribute('data-labels');
    open('/projects/scarab-app/review?case=home');
    await screen.findByRole('heading', { name: 'Scarab app: Home page' });
    expect(document.documentElement).toHaveAttribute('data-labels', 'on');
  });
});

describe('Keyboard shortcuts dialog', () => {
  beforeEach(resetStorage);

  it('changes a key, refuses one in use, and the screen follows', async () => {
    open();
    const dialog = await openShortcuts();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();
    // The screen's keys wait while the dialog is open.
    key('l');
    expect(list()).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change the key for Approve' }));
    const capture = within(dialog).getByRole('textbox', { name: 'New key for Approve' });
    expect(capture).toHaveFocus();
    fireEvent.keyDown(capture, { key: 't' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('t is used by Comments; choose another.');
    expect(capture).toHaveAccessibleDescription('t is used by Comments; choose another.');
    fireEvent.keyDown(capture, { key: '7' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Use a letter, a to z.');
    fireEvent.keyDown(capture, { key: 'Escape' });
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change the key for All cases' }));
    fireEvent.keyDown(within(dialog).getByRole('textbox', { name: 'New key for All cases' }), { key: 'Y' });
    expect(shortcutSettings().keys).toEqual({ list: 'y' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    key('l');
    expect(list()).toBeNull();
    key('y');
    expect(list()).not.toBeNull();
    // The hover label and aria-keyshortcuts say the new key.
    expect(screen.getByRole('button', { name: /^Case \d+ \/ \d+, all cases$/ })).toHaveAttribute(
      'aria-keyshortcuts',
      'y',
    );
  });

  it('turns one shortcut off, or all single keys, with Alt+Shift instead; Reset brings them back', async () => {
    open();
    const dialog = await openShortcuts();
    fireEvent.click(within(dialog).getByRole('switch', { name: 'All cases shortcut' }));
    expect(shortcutSettings().off).toEqual(['list']);
    expect(within(dialog).getByRole('button', { name: 'Change the key for All cases' })).toBeDisabled();
    const single = within(dialog).getByRole('switch', { name: 'Single-key shortcuts' });
    expect(single).toHaveAccessibleDescription(/^One key, no modifier\./);
    fireEvent.click(single);
    expect(single).toHaveAttribute('aria-checked', 'false');
    expect(single).toHaveAccessibleDescription(/Alt\+Shift \+ key \(Option\+Shift on a Mac\)/);
    expect(within(dialog).getByRole('switch', { name: 'Next case shortcut' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset to defaults' }));
    expect(shortcutSettings()).toEqual(DEFAULT_SETTINGS);
    fireEvent.click(single);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    key('l');
    expect(list()).toBeNull();
    key('Ò', { code: 'KeyL', altKey: true, shiftKey: true });
    expect(list()).not.toBeNull();
  });

  it('never acts on a key typed into a field', async () => {
    open();
    await screen.findByRole('heading', { name: 'Scarab app: Checkout error' });
    key('c');
    const box = await screen.findByRole('textbox');
    key('l', {}, box);
    expect(list()).toBeNull();
    saveShortcuts(settings({ single: false }));
    key('Ò', { code: 'KeyL', altKey: true, shiftKey: true }, box);
    expect(list()).toBeNull();
  });
});
