/* The sample's screens, one function per case. A board is the design a shot is compared with;
   each board differs from its shot in one small, visible way, as real boards do. */
import type { Canvas } from './canvas.js';
import { textWidth } from './canvas.js';
import {
  blank,
  button,
  checkbox,
  field,
  mark,
  phoneBars,
  pill,
  sidebar,
  sidebarWidth,
  toggle,
  type Palette,
  type Skin,
  type Viewport,
} from './chrome.js';

export interface Draw {
  skin: Skin;
  viewport: Viewport;
  board?: boolean;
  /** The sample's second revision (`build.ts --next`): two inbox tasks edited in the light skin. */
  next?: boolean;
}

const left = sidebarWidth + 40;

const tasks = [
  { title: 'Repot the ferns', tag: 'Garden', due: 'Dec 12', done: true },
  { title: 'Pay the water bill', tag: 'Home', due: 'Dec 13', done: true },
  { title: 'Sort seed packets', tag: 'Later', due: 'Dec 14', done: false },
  { title: 'Prune the roses', tag: 'Garden', due: 'Dec 14', done: false },
  { title: 'Return books', tag: 'Errand', due: 'Dec 15', done: false },
  { title: 'Fix the gate latch', tag: 'Home', due: 'Dec 16', done: false },
  { title: 'Order compost', tag: 'Garden', due: 'Dec 18', done: false },
  { title: 'Buy twine', tag: 'Errand', due: 'Dec 20', done: false },
  { title: 'Clean gutters', tag: 'Home', due: 'Dec 22', done: false },
];

/** The second revision's light inbox: one task renamed, another due a day earlier. */
const nextTasks = tasks.map((t) =>
  t.title === 'Return books'
    ? { ...t, title: 'Return library books' }
    : t.title === 'Buy twine'
      ? { ...t, due: 'Dec 19' }
      : t,
);

const tagInk = (p: Palette, tag: string) => (tag === 'Later' ? p.paleTag : p.muted);
const paleRow = tasks.findIndex((t) => t.tag === 'Later');
const tagBox = { width: textWidth('Later', 1) + 16, height: 18 };

/** Where the pale "Later" tag sits in each inbox: the box of the sample's contrast finding. */
export const paleTagBox: Record<Viewport, { x: number; y: number; width: number; height: number }> = {
  desktop: { x: 1280 - 40 - 240, y: 148 + paleRow * 56 + 19, ...tagBox },
  phone: { x: 68, y: 148 + paleRow * 68 + 34, ...tagBox },
};

function chips(c: Canvas, p: Palette, x: number, y: number) {
  let at = x;
  for (const [n, label] of ['All', 'Today', 'Later'].entries())
    at += 8 + pill(c, at, y, label, n === 0 ? { fill: p.accent, ink: p.onAccent } : { fill: p.faint, ink: p.muted });
}

function inboxDesktop(c: Canvas, p: Palette, tasks: typeof nextTasks) {
  const width = c.width - left - 40;
  sidebar(c, p, 'Inbox');
  const title = c.text(left, 40, 'Inbox', 4, p.ink);
  c.text(left + title + 16, 52, '7 open', 2, p.muted);
  button(c, p, { x: c.width - 40 - 140, y: 36, w: 140, label: 'New task' });
  chips(c, p, left, 108);
  c.outline({ x: left, y: 148, w: width, h: tasks.length * 56 }, 12, { line: p.line, fill: p.surface });
  tasks.forEach((task, n) => {
    const y = 148 + n * 56;
    checkbox(c, p, left + 32, y + 28, task.done);
    c.text(left + 60, y + 21, task.title, 2, task.done ? p.muted : p.ink);
    pill(c, left + width - 240, y + 19, task.tag, { fill: p.faint, ink: tagInk(p, task.tag) });
    c.text(left + width - 110, y + 21, task.due, 2, p.muted);
    if (n < tasks.length - 1) c.rect({ x: left + 16, y: y + 55, w: width - 32, h: 1 }, p.line);
  });
}

function inboxPhone(c: Canvas, p: Palette, board: boolean, tasks: typeof nextTasks) {
  phoneBars(c, p, 'Inbox', 'Inbox');
  chips(c, p, 20, 116);
  tasks.slice(0, 7).forEach((task, n) => {
    const y = 148 + n * 68;
    c.outline({ x: 16, y: y, w: c.width - 32, h: 60 }, 12, { line: p.line, fill: p.surface });
    checkbox(c, p, 44, y + 30, task.done);
    c.text(68, y + 14, task.title, 2, task.done ? p.muted : p.ink);
    const w = pill(c, 68, y + 34, task.tag, { fill: p.faint, ink: tagInk(p, task.tag) });
    c.text(68 + w + 10, y + 40, task.due, 1, p.muted);
  });
  // The board's add button is a rounded square; the build shipped a circle.
  if (board) c.round({ x: 306, y: 684, w: 56, h: 56 }, 16, p.accent);
  else c.circle(334, 712, 28, p.accent);
  c.text(325, 703, '+', 3, p.onAccent);
}

export function inbox({ skin, viewport, board = false, next = false }: Draw): Canvas {
  const { c, p } = blank(skin, viewport);
  const list = next && skin === 'light' ? nextTasks : tasks;
  if (viewport === 'desktop') inboxDesktop(c, p, list);
  else inboxPhone(c, p, board, list);
  return c;
}

/** Sign in: the board's button has square corners; the build made it a pill. */
export function signIn({ skin, viewport, board = false }: Draw): Canvas {
  const { c, p } = blank(skin, viewport);
  const desktop = viewport === 'desktop';
  const w = desktop ? 340 : c.width - 48;
  const x = Math.round((c.width - w) / 2);
  const top = desktop ? 150 : 80;
  if (desktop) c.outline({ x: x - 40, y: top, w: w + 80, h: 480 }, 16, { line: p.line, fill: p.surface });
  mark(c, p, Math.round(c.width / 2) - 24, top + 40, 48);
  const title = 'Sign in to Mossy';
  c.text(Math.round((c.width - textWidth(title, 3)) / 2), top + 112, title, 3, p.ink);
  c.lines(Math.round(c.width / 2) - 130, top + 146, [260], p.line);
  field(c, p, { x, y: top + 180, w }, 'Email');
  field(c, p, { x, y: top + 260, w }, 'Password');
  button(c, p, { x, y: top + 356, w, label: 'Continue', radius: board ? 8 : 20 });
  const link = 'Forgot password?';
  c.text(Math.round((c.width - textWidth(link, 2)) / 2), top + 420, link, 2, p.accent);
  return c;
}

const checklist = ['Pick larger pots', 'Mix soil and grit', 'Water after repotting', 'Move to the north window'];

function detailBody(c: Canvas, p: Palette, x: number, top: number) {
  const meta = [
    ['Due', 'Dec 12'],
    ['Project', 'Garden'],
  ] as const;
  meta.forEach(([label, value], n) => {
    c.text(x, top + n * 32, label, 2, p.muted);
    c.text(x + 120, top + n * 32, value, 2, p.ink);
  });
  c.text(x, top + 80, 'Notes', 2, p.ink);
  c.lines(x, top + 108, c.width > 600 ? [560, 600, 520, 380] : [330, 300, 340, 200], p.line);
  c.text(x, top + 196, 'Checklist', 2, p.ink);
  checklist.forEach((item, n) => {
    const y = top + 228 + n * 36;
    c.round({ x: x, y: y - 4, w: 20, h: 20 }, 5, n < 2 ? p.accent : p.line);
    if (n >= 2) c.round({ x: x + 2, y: y - 2, w: 16, h: 16 }, 4, p.bg);
    c.text(x + 32, y, item, 2, n < 2 ? p.muted : p.ink);
  });
}

function activity(c: Canvas, p: Palette) {
  const x = c.width - 360;
  c.rect({ x: x, y: 0, w: 360, h: c.height }, p.surface);
  c.rect({ x: x, y: 0, w: 1, h: c.height }, p.line);
  c.text(x + 32, 40, 'Activity', 2, p.ink);
  [88, 184, 280].forEach((y, n) => {
    c.circle(x + 44, y + 12, 12, p.faint);
    c.round({ x: x + 68, y: y, w: 260, h: 72 }, 10, p.faint);
    c.lines(x + 84, y + 16, n === 1 ? [200, 150] : [220, 180, 120], p.line);
  });
  c.outline({ x: x + 32, y: c.height - 88, w: 296, h: 44 }, 8, { line: p.line, fill: p.bg });
  c.text(x + 48, c.height - 72, 'Add a comment', 2, p.muted);
}

export function taskDetail({ skin, viewport }: Draw): Canvas {
  const { c, p } = blank(skin, viewport);
  if (viewport === 'desktop') {
    sidebar(c, p, 'Inbox');
    activity(c, p);
    c.text(left, 40, 'Inbox / Task', 2, p.muted);
    c.text(left, 72, 'Repot the ferns', 4, p.ink);
    detailBody(c, p, left, 136);
    button(c, p, { x: left, y: 560, w: 140, label: 'Mark done' });
    button(c, p, { x: left + 156, y: 560, w: 110, label: 'Snooze', quiet: true });
  } else {
    c.text(20, 64, '< Task', 2, p.muted);
    c.text(20, 104, 'Repot the ferns', 3, p.ink);
    detailBody(c, p, 20, 156);
    button(c, p, { x: 20, y: c.height - 72, w: c.width - 40, label: 'Mark done' });
  }
  return c;
}

const switches = [
  ['Daily summary', true],
  ['Remind me the evening before', true],
  ['Weekly review', false],
  ['Sounds', false],
] as const;

/** Settings. On a phone the long reminder label runs under its switch: the case's known issue. */
export function settings({ skin, viewport }: Draw): Canvas {
  const { c, p } = blank(skin, viewport);
  const desktop = viewport === 'desktop';
  const x = desktop ? left : 20;
  const w = desktop ? 640 : c.width - 40;
  if (desktop) {
    sidebar(c, p, 'Settings');
    c.text(left, 40, 'Settings', 4, p.ink);
    c.outline({ x: left, y: 100, w: w, h: 150 }, 12, { line: p.line, fill: p.surface });
    c.circle(left + 52, 140, 28, p.faint);
    field(c, p, { x: left + 104, y: 116, w: 240 }, 'Name');
    field(c, p, { x: left + 368, y: 116, w: 240 }, 'Email');
  } else {
    phoneBars(c, p, 'Settings', 'Settings');
    c.circle(48, 140, 24, p.faint);
    c.lines(84, 128, [160, 110], p.line);
  }
  const top = desktop ? 290 : 200;
  c.text(x, top, 'Notifications', 2, p.ink);
  switches.forEach(([label, on], n) => {
    const y = top + 36 + n * 52;
    c.text(x, y + 8, label, 2, p.ink);
    toggle(c, p, x + w - 44, y, on);
    if (n < switches.length - 1) c.rect({ x: x, y: y + 38, w: w, h: 1 }, p.line);
  });
  return c;
}

/** A first-visit tip over the inbox; the case list does not have it yet (an unlisted case). */
export function inboxTip({ skin, viewport }: Draw): Canvas {
  const c = inbox({ skin, viewport });
  const p = blank(skin, viewport).p;
  c.rect({ x: 0, y: 0, w: c.width, h: c.height }, [0, 0, 0], 0.45);
  button(c, p, { x: c.width - 40 - 140, y: 36, w: 140, label: 'New task' });
  const x = c.width - 40 - 320;
  c.round({ x: x, y: 92, w: 320, h: 150 }, 12, p.surface);
  c.text(x + 24, 116, 'Tip: press N', 2, p.ink);
  c.lines(x + 24, 144, [260, 220], p.line);
  button(c, p, { x: x + 196, y: 186, w: 100, label: 'Got it' });
  button(c, p, { x: x + 100, y: 186, w: 84, label: 'Skip', quiet: true });
  return c;
}
