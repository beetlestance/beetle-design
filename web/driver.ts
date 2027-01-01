import { Eyes, type Size } from './src/features/design/changed/eyes.js';
import type { LoadPayload, Shared, Page, Revealed } from './frame/protocol.js';
let frame: Eyes;
let source: string;
let scrolled = false;
export function start(html: string) {
  source = html;
  document.body.style.cssText = 'margin:0;overflow:hidden';
  frame = new Eyes(html);
}
/** The sides nobody looks at: only read, or taken a picture of. */
const COMPACT = new Set(['from', 'to', 'analysis', 'part']);
// Each side and the preview have separate immutable inputs.
const shared = new Map<string, Shared>();
export async function draw(
  side: string,
  payload: Omit<LoadPayload, 'key'> | Omit<Page, 'key'>,
  size: Size,
  loadOnly = false,
) {
  // Revealing a comment can move nested scroll containers. Reset before
  // the next drawing so no comparison inherits that scroll position.
  if (scrolled) {
    frame.close();
    frame = new Eyes(source);
    scrolled = false;
  }
  if ('components' in payload) {
    const { css, components, schema, tokens } = payload;
    shared.set(side, { css, components, schema, tokens });
  }
  const base = shared.get(side);
  if (!base) throw new Error('Missing version inputs');
  const from = performance.now();
  const { reason, took } = await frame.load({ ...base, ...payload, compact: COMPACT.has(side) }, size);
  const loaded = performance.now();
  const load = loaded - from;
  took.overhead = Math.max(0, load - Object.values(took).reduce((a, b) => a + b, 0));
  if (loadOnly) return { answer: reason, load, took, read: 0 };
  if (reason !== null) throw new Error('Page failed to load');
  const answer = await frame.see(size);
  return { answer, load, took, read: performance.now() - loaded };
}

/** Every element's final styles on the page drawn, seen or not. */
export const styles = (size: Size) => frame.see(size, true);

export async function focus(anchor: Revealed) {
  const marks = await frame.focus(anchor);
  scrolled = marks.scrolled;
  return { ...marks, width: innerWidth, height: innerHeight };
}

import type { CheckWanted, Anchor, Wanted } from './frame/protocol.js';
import type { Design, ScreenDef, StateDef } from './src/features/design/model.js';
import { drawingOf, keepSources } from './src/features/design/model.js';
import { stampOf } from './src/features/design/stamp.js';
import { screenContent, profileOf } from './src/features/design/breaking/screen.js';
import { unstamp } from './frame/expand.js';
import { openTargets } from './frame/address.js';
import { reasonOf, NO_TARGET } from './frame/render.js';
import { parseMarkup, parseComponent } from './src/features/design/markup.js';
import { boardsOf } from './src/features/design/sampleBoards.js';
import { fieldsOn, keptNames as namesOf, listChecks as listOf, type Said } from './src/features/design/listing.js';
import type { DesignResults } from '@beetle-design/contracts';

let design: Design;
export function select(data: Design) {
  design = data;
}
/** The files the selected design was read from (model.ts `sourceOf`). */
export function sources(files: [string, string][]) {
  keepSources(design, new Map(files));
}
function screenFor(id: string) {
  const screen = design.screens.find((s) => s.id === id);
  if (!screen) throw new Error('Unknown screen');
  return screen;
}
export function stamp(id: string, profile: string) {
  return stampOf(design, screenFor(id), profile);
}
export function content(id: string) {
  const screen = screenFor(id);
  const { fixture, fields, states, at, alike, navigation } = screenContent(design, screen, profileOf(screen));
  // Only values cross to the worker, which adds `in` itself (`perState`).
  return { fixture, fields, states: [...states], at: [...at], alike: [...alike], navigation: [...navigation] };
}
const COVERAGE_MS = 10_000;

/** Why each of these states of a screen would not draw: as many as `COVERAGE_MS` allows, and at least
    one, so that many states are read in several calls. A flat screen's share one page, so that is read
    once; a folder's each have their own. */
export function coverage(id: string, profile: string, states: string[]) {
  const screen = screenFor(id);
  const asked = states.map((name) => screen.states.find((s) => s.id === name)!);
  if (!design.folders?.pages[id]) return reasonsOn(screen, asked, profile);
  const until = performance.now() + COVERAGE_MS;
  const reasons: (string | null)[] = [];
  for (const state of asked) {
    reasons.push(...reasonsOn(screen, [state], profile));
    if (performance.now() >= until) break;
  }
  return reasons;
}

/** Why each of these states would not draw, all on the page of the first. */
function reasonsOn(screen: ScreenDef, states: StateDef[], profile: string) {
  const state = states[0];
  if (!state) return [];
  const drawing = drawingOf(design, { screen, state, profile, skin: design.file.skins[0]?.id ?? '' });
  if (!drawing.ok) return states.map(() => drawing.reason);
  const { payload } = drawing;
  const root = parseMarkup(payload.screen);
  unstamp(root);
  const reason = reasonOf({ ...payload, open: null, key: 0 }, root, parseComponent);
  const targets = openTargets(root, payload.screenPath);
  return states.map(({ open }) => reason ?? (open === null || targets.has(open) ? null : NO_TARGET(open)));
}
/** The pages of the components with a sample, which only a browser can put together. */
export const boards = () => boardsOf(design);
export const check = (wanted: CheckWanted) => frame.check(wanted);
export const look = () => frame.look();
export const explain = (wanted: Wanted[]) => frame.explain(wanted);
export const rects = (anchors: Anchor[]) => frame.rects(anchors);

/* The list Checks shows, from kept results alone (listing.ts). The results come in several turns:
   there can be more of them than one message holds. */
const kept = new Map<string, DesignResults['results'][number]>();
export const keptNames = () => namesOf(design);
/** Read ahead of the list, a screen a call, so that no one call takes as long as all of them. */
export const countFields = (id: string) => fieldsOn(design, screenFor(id));
export function forget() {
  kept.clear();
}
export function keep(results: DesignResults['results']) {
  for (const item of results) kept.set(item.name, item);
}
export function listChecks(said: Said) {
  const list = listOf(design, kept, said);
  kept.clear();
  return list;
}
