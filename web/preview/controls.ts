/* The preview's controls: the screens and states, and the skin, viewport and content. Each is a link or
   changes the address; the page draws what the address says. */
import type { PreviewData, PreviewScreen } from '@beetle-design/contracts/preview';
import { addressOf, stateAddress, type Shown } from './address.js';

export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const words = (id: string) => id.replaceAll('-', ' ');

function make(tag: string, attributes: Record<string, string>, ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const TONE: Record<PreviewScreen['status'], string> = {
  approved: 'is-ok',
  changed: 'is-warn',
  later: 'is-warn',
  changes: 'is-fail',
  fixed: 'is-warn',
  undecided: '',
};
const approval = (screen: PreviewScreen) => (screen.status === 'approved' ? 'Approved' : 'Not approved');

function railSection(shown: Shown, screen: PreviewScreen): HTMLElement {
  const dot = make('span', { class: `dot ${TONE[screen.status]}`.trim(), 'aria-hidden': 'true' });
  const links = screen.states.map((state) => {
    const here = state === shown.state ? { 'aria-current': 'page' } : {};
    return make('a', { href: stateAddress(shown, screen, state.id), ...here }, words(state.id));
  });
  return make('section', {}, make('h2', {}, dot, screen.title, make('small', {}, approval(screen))), ...links);
}

/** The same list as one control, for a phone. */
function picks(shown: Shown, screen: PreviewScreen): HTMLElement {
  const mark = screen.status === 'approved' ? '' : ' (not approved)';
  const options = screen.states.map((state) => {
    const selected = state === shown.state ? { selected: '' } : {};
    const value = stateAddress(shown, screen, state.id);
    return make('option', { value, ...selected }, `${screen.title} · ${words(state.id)}`);
  });
  return make('optgroup', { label: `${screen.title}${mark}` }, ...options);
}

interface Segment {
  id: string;
  /** The part of the address it changes. */
  name: string;
  on: string;
  /** Why one cannot be chosen now. */
  off?: (id: string) => string | undefined;
}

function segment({ id, name, on, off }: Segment, shown: Shown, list: readonly { id: string; label: string }[]) {
  const group = byId(id);
  const focused = group.contains(document.activeElement);
  const buttons = list.map((x) => {
    const why = off?.(x.id);
    const cannot = why === undefined ? {} : { disabled: '', title: why };
    const button = make('button', { type: 'button', 'aria-pressed': String(x.id === on), ...cannot }, x.label);
    button.addEventListener('click', () => (window.location.hash = addressOf(shown, { [name]: x.id })));
    return button;
  });
  group.replaceChildren(...buttons);
  if (focused) group.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
}

export function drawControls(data: PreviewData, shown: Shown): void {
  const { screen, state, skin, vp, profile } = shown;
  const rail = byId('rail');
  const focused = rail.contains(document.activeElement);
  rail.replaceChildren(...data.screens.map((s) => railSection(shown, s)));
  if (focused) rail.querySelector<HTMLElement>('[aria-current]')?.focus();
  byId('pick').replaceChildren(...data.screens.map((s) => picks(shown, s)));
  segment({ id: 'skins', name: 'skin', on: skin.id }, shown, data.skins);
  segment({ id: 'vps', name: 'vp', on: vp.id }, shown, data.viewports);
  const off = (id: string) =>
    screen.profiles.includes(id) ? undefined : `${screen.title} is not designed with this content`;
  segment({ id: 'profiles', name: 'profile', on: profile.id, off }, shown, data.profiles);
  byId<HTMLAnchorElement>('alone').href = addressOf(shown, { bare: '1' });
  byId('caption').textContent = `${screen.title} · ${words(state.id)}`;
}
