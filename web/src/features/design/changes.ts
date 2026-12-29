/* What Compare lists: the elements and files the installation says differ, with what differs read
   from the two versions' files, and which screen and state show each. */
import type { DesignChangesResponse } from '@beetle-design/contracts';
import { flatPath } from '@beetle-design/contracts/folders';
import { openTarget } from '../../../frame/address.js';
import type { Anchor } from '../../../frame/protocol.js';
import { elementIn, tagOf } from './elements.js';
import type { Design, ScreenDef, StateDef } from './model.js';
import { placeSaid } from './moves.js';
import { lineName } from './partName.js';

export interface ChangeItem {
  /** `Looks` is measured on the two pages; the others are read from the files. */
  kind: 'Element' | 'Tokens' | 'Flow' | 'File' | 'Looks';
  title: string;
  detail: string;
  file?: string;
  anchor?: Anchor;
  /** The heading it is listed under: its component, on a sheet. */
  group?: string;
  /** The skin a token change shows in. */
  skin?: string;
}

const short = (s: string) => (s.length > 60 ? `${s.slice(0, 57)}…` : s);

const ownText = (el: Element) =>
  [...el.childNodes]
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

function difference(before: Element, after: Element): string {
  const names = new Set([...before.getAttributeNames(), ...after.getAttributeNames()]);
  const parts = [...names].flatMap((name) => {
    const a = before.getAttribute(name);
    const b = after.getAttribute(name);
    return a === b ? [] : [`${name} changed: ${short(a ?? 'none')} → ${short(b ?? 'none')}`];
  });
  if (ownText(before) !== ownText(after))
    parts.push(`text changed: “${short(ownText(before))}” → “${short(ownText(after))}”`);
  return parts.join(' · ') || 'its children changed';
}

const nameOf = (file: string) => file.replace(/^.*\//, '').replace(/\.[a-z]+$/, '');

/** "tasks · Mark done button"; a component's own element is not said twice. */
function titleOf(design: Design, anchor: Anchor, profile: string): string {
  const file = nameOf(anchor.file);
  const screen = /^screens\/(.+)\.html$/.exec(anchor.file)?.[1];
  const name = lineName(design, anchor, profile, screen);
  return name.toLowerCase().startsWith(file.replaceAll('-', ' ')) ? name : `${file} · ${name}`;
}

type Change = DesignChangesResponse['elements'][number];

function elementItem(from: Design, to: Design, change: Change, profile: string): ChangeItem {
  const anchor = { file: change.file, id: change.id };
  const before = elementIn(from, anchor);
  const after = elementIn(to, anchor);
  const detail =
    before && after ? difference(before, after) : `${change.change}: ${tagOf(after ? to : from, anchor) ?? 'element'}`;
  const title = titleOf(after ? to : from, anchor, profile);
  return { kind: 'Element', title, detail, file: change.file, anchor };
}

function tokenItems(from: Design, to: Design): ChangeItem[] {
  const sets = (d: Design) => ({ all: d.tokens.all, ...d.tokens.skins });
  const before: Record<string, Record<string, string>> = sets(from);
  const after: Record<string, Record<string, string>> = sets(to);
  return Object.keys({ ...before, ...after }).flatMap((skin) =>
    Object.keys({ ...before[skin], ...after[skin] })
      .filter((name) => before[skin]?.[name] !== after[skin]?.[name])
      .map((name) => ({
        kind: 'Tokens' as const,
        title: `${name} · ${skin === 'all' ? 'every skin' : skin}`,
        detail: `${before[skin]?.[name] ?? 'none'} → ${after[skin]?.[name] ?? 'none'}`,
        file: 'tokens.json',
        ...(skin === 'all' ? {} : { skin }),
      })),
  );
}

/** "Home to Review, default", the places a flow goes through; "none" where it was not there. */
const pathSaid = (design: Design, path: readonly string[]) =>
  path
    .map((place) => {
      const [screen = '', state = ''] = place.split('.');
      return placeSaid(design, { screen, state });
    })
    .join(' → ') || 'none';

function flowItems(answer: DesignChangesResponse, from: Design, to: Design): ChangeItem[] {
  return (answer.flows ?? []).map((flow) => ({
    kind: 'Flow',
    title: flow.name,
    detail: `${pathSaid(from, flow.before)} became ${pathSaid(to, flow.after)}`,
    file: 'flows.json',
  }));
}

export function changeItems(answer: DesignChangesResponse, from: Design, to: Design, profile: string): ChangeItem[] {
  const elements = answer.elements.map((change) => elementItem(from, to, change, profile));
  const tokens = tokenItems(from, to);
  // A file whose changes are already listed by element or token is not listed again.
  const listed = new Set([...elements, ...tokens].map((i) => i.file));
  const flows = flowItems(answer, from, to);
  const files = (['added', 'removed', 'changed'] as const).flatMap((how) =>
    answer.files[how]
      .filter((path) => !listed.has(path))
      .map((path) => ({ kind: 'File' as const, title: path, detail: `file ${how}`, file: path })),
  );
  return [...elements, ...tokens, ...flows, ...files];
}

const PLACED = /<ui-([a-z0-9-]+)/g;

/** Read once per version and screen: the list asks again for each change it holds, on every drawing. */
const placed = new WeakMap<Design, Map<string, Set<string>>>();

/** The components a screen places, and those that they place in turn. */
function placedBy(design: Design, screen: string): Set<string> {
  const screens = placed.get(design) ?? new Map<string, Set<string>>();
  placed.set(design, screens);
  const known = screens.get(screen) ?? readPlaced(design, screen);
  screens.set(screen, known);
  return known;
}

function readPlaced(design: Design, screen: string): Set<string> {
  const found = new Set<string>();
  const read = [design.html[screen] ?? ''];
  for (let text = read.pop(); text !== undefined; text = read.pop())
    for (const [, name = ''] of text.matchAll(PLACED)) {
      if (found.has(name)) continue;
      found.add(name);
      read.push(design.components[name] ?? '');
    }
  return found;
}

const uses = (design: Design, screen: string, component: string) => placedBy(design, screen).has(component);

/** `screens/inbox.html`, or a file of that screen's folder, as `screens` and the name. */
const partsOf = (file: string) =>
  flatPath(file)
    .replace(/\.html$/, '')
    .split('/');

/** Whether a change can show on a screen: all can but another screen's own, and a component that
    neither version places on it. */
export function concerns(item: ChangeItem, from: Design, to: Design, screen: string): boolean {
  if (!item.file) return true;
  const [folder, name = ''] = partsOf(item.file);
  if (folder === 'screens') return name === screen;
  return folder !== 'components' || uses(from, screen, name) || uses(to, screen, name);
}

/** The screen that shows a change: its own, one that places its component, else the one on screen. */
export function screenOf(item: ChangeItem, to: Design, current: ScreenDef): ScreenDef {
  if (item.kind === 'Looks' || !item.file) return current;
  const [folder, name = ''] = partsOf(item.file);
  if (folder === 'screens') return to.screens.find((s) => s.id === name) ?? current;
  if (folder !== 'components' || uses(to, current.id, name)) return current;
  return to.screens.find((s) => uses(to, s.id, name)) ?? current;
}

/** Whether an element is, or is inside, what a state opens. */
const within = (el: Element, screenPath: string, open: string): boolean =>
  openTarget(el.getRootNode() as ParentNode, screenPath, open)?.contains(el) === true;

/** In a screen kept as a folder, the first state that shows the element changed. */
function firstShowing(item: ChangeItem | undefined, design: Design, { id, states }: ScreenDef) {
  if (!item?.anchor || !item.file?.startsWith('screens/')) return undefined;
  const first = design.folders?.shown[id]?.[item.anchor.id];
  return states.find((s) => s.id === first);
}

/** For a change in the files, the state that opens what holds the element; else the one in the link
    (`asked`), or the screen's default. */
export function stateOf(
  item: ChangeItem | undefined,
  design: Design,
  screen: ScreenDef,
  asked: string | null,
): StateDef {
  const el = item?.kind === 'Element' && item.anchor ? elementIn(design, item.anchor) : undefined;
  const named = item && item.kind !== 'Looks' ? undefined : screen.states.find((s) => s.id === asked);
  if (named) return named;
  const open =
    firstShowing(item, design, screen) ??
    screen.states.find((s) => s.open !== null && el && within(el, `screens/${screen.id}.html`, s.open));
  return open ?? screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);
}
