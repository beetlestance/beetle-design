import { isSmall, scale, THUMB_WIDTH } from './thumbnails.js';
import type { Unit, Drawing } from '../../web/renderer.js';
import { imageId, type Image } from './images.js';
import {
  checkDesignPreviewRequest,
  type DesignPreviewRequest,
  type DesignPreviewMarks,
} from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf, withBoards } from '../../web/renderer.js';
import { clocked, count, timed } from './meter.js';
import { design } from './inputs.js';
import { address, surface, surfaceKey, type Open, type Session } from './surface.js';

type Version = ReturnType<typeof design>;
let recent: { id: string; data: Version } | undefined;
/** What is worked out about a version is kept with it, so opening another of its screens is quick. */
const HELD_MS = 120_000;
let release: ReturnType<typeof setTimeout> | undefined;

/** Keeps a version just read for the job after this one. */
export function keepVersion(project: string, data: Version) {
  hold(JSON.stringify([project, data.versionId, null]), data);
}

function hold(id: string, data: Version) {
  recent = { id, data };
  clearTimeout(release);
  release = setTimeout(() => {
    recent = undefined;
  }, HELD_MS);
  return data;
}

export async function version(wire: Channel, id: string) {
  if (recent?.id === id) return hold(id, recent.data);
  const files = await timed('backend', async () => {
    await wire.send('files');
    return wire.read();
  });
  return hold(
    id,
    clocked('plan', () => design(files)),
  );
}

function first(d: Version, theme: string) {
  const screen = d.screens[0];
  if (!screen) return;
  const state = screen.states.find((s) => s.open === null) ?? screen.states[0];
  const viewport = d.file.viewports.find((v) => v.id === 'desktop') ?? d.file.viewports[0];
  const skin = d.file.skins.find((s) => s.id === theme) ?? d.file.skins[0];
  return { screen, state, profile: screen.profiles[0], viewport, skin };
}
/** A design with no screens has its card drawn from the first component page. */
async function shownOf(session: Session, d: Version, q: DesignPreviewRequest) {
  if (q.screen !== undefined || d.screens.length > 0) return d;
  return withBoards(d, await session.exclusive(() => session.browser.read(d, 'boards')));
}
function selected(d: Version, q: DesignPreviewRequest) {
  const screen = d.screens.find((s) => s.id === q.screen);
  if (!screen) return;
  return {
    screen,
    state: screen.states.find((s) => s.id === q.state),
    profile: q.profile,
    viewport: d.file.viewports.find((v) => v.id === q.viewport),
    skin: d.file.skins.find((s) => s.id === q.skin),
  };
}
function location(d: Version, q: DesignPreviewRequest) {
  const at = q.screen === undefined ? first(d, q.skin) : selected(d, q);
  if (!at) return;
  const { screen, state, profile, viewport, skin } = at;
  if (!state || !viewport || !skin || !profile || !screen.profiles.includes(profile)) return;
  const page = drawingOf(d, { screen, state, profile, skin: skin.id });
  if (page.ok) return { payload: page.payload, viewport };
}

type Page = NonNullable<ReturnType<typeof location>>;

async function capture(session: Session, { payload, viewport }: Page, q: DesignPreviewRequest, key: string) {
  if (!q.file || !q.element) {
    const image = await surface(session, payload, viewport, 'preview');
    const png = await image.pixels();
    session.images.remember(key, image.id);
    return { png, marks: undefined, id: image.id };
  }
  // Only a changed scroll position needs its own PNG. Measure on the same
  // surface that will be captured and never store a scrolled comparison side.
  const hash = await session.browser.draw('preview', payload, viewport);
  const anchor = { file: q.file, id: q.element, ...(q.row !== undefined ? { row: Number(q.row) } : {}) };
  const marks = await session.browser.focus(anchor);
  const original = surfaceKey(payload, viewport);
  const name = marks.scrolled ? JSON.stringify(['reveal', original, anchor]) : original;
  const image = await session.images.image(name, session.setup, {
    draw: async () => hash,
    capture: () => session.browser.capture(),
    styles: () => session.browser.styles(viewport),
  });
  if (image.hash !== hash) throw new Error('Preview differs from saved surface');
  const png = await image.pixels();
  session.images.remember(key, image.id, marks);
  return { png, marks, id: image.id };
}

// An address may be new even if comparison already saved this exact image.
// A marked request also needs rectangles measured at its own scroll position.
function linked(session: Session, page: Page, key: string, width: number) {
  const id = imageId(session.setup, surfaceKey(page.payload, page.viewport));
  if (!session.images.available(id)) return;
  session.images.remember(key, id);
  count('previewsLinked');
  return session.images.lookup(key, width);
}

async function requestPicture(session: Session, page: Page, q: DesignPreviewRequest, key: string) {
  const found = await session.exclusive(
    async () => session.images.lookup(key, Number(q.width)) ?? capture(session, page, q, key),
  );
  // Release the page before resizing. A failed derivative must not hide a
  // successfully captured original or its outline.
  if ('id' in found) {
    try {
      await session.images.thumbnail(found.id, found.png);
      // Match the resampling path of subsequent reads.
      if (Number(q.width) <= THUMB_WIDTH) return session.images.lookup(key, Number(q.width)) ?? found;
    } catch {
      count('thumbnailFailures');
    }
  }
  return found;
}

export async function preview(wire: Channel, open: Open, job: unknown[]) {
  const query = checkDesignPreviewRequest(job[2]);
  if (!query.ok || typeof job[1] !== 'string') throw new Error('Invalid preview');
  const session = await open();
  const q = query.value;
  const key = address(session, job[1], q);
  const width = Number(q.width);
  const saved = session.images.lookup(key, width);
  if (saved) {
    count('previewsReused');
    return sendPicture(wire, session, saved, width);
  }
  const result = await resolvePicture(wire, session, job, q, key);
  if (typeof result === 'string') return wire.send(result);
  await sendPicture(wire, session, result, width);
}

async function resolvePicture(wire: Channel, session: Session, job: unknown[], q: DesignPreviewRequest, key: string) {
  const id = JSON.stringify([job[3], job[1], q.direction]);
  const readOnly = job[4] === 'cached';
  if (readOnly && recent?.id !== id) return 'miss';
  const data = await version(wire, id);
  const page = location(await shownOf(session, data, q), q);
  if (!page) return 'missing';
  if (!q.element) {
    const hit = linked(session, page, key, Number(q.width));
    if (hit) return hit;
  }
  if (readOnly) return 'miss';
  count('previewsDrawn');
  return requestPicture(session, page, q, key);
}

async function sendPicture(
  wire: Channel,
  session: Session,
  { png, marks }: { png: Uint8Array; marks: DesignPreviewMarks | undefined },
  width: number,
) {
  if (marks) await wire.send(marks);
  session.signal.throwIfAborted();
  const bytes =
    isSmall(png) || width >= Buffer.from(png.buffer, png.byteOffset, png.byteLength).readUInt32BE(16)
      ? Buffer.from(png)
      : await scale(png, width);
  if (bytes.length > 20 * 1024 * 1024) throw new Error('Oversize preview');
  await wire.send(bytes.toString('base64'));
}

export type Target = Unit['to'] & { profile: string; skin: string; viewport: Drawing['viewport'] };
type Finding = { anchor: { file: string; id: string } | null };

function onHome({ design, skin, screen, state, profile, viewport }: Target) {
  const home = first(design, skin);
  return (
    home?.screen === screen &&
    home.state === state &&
    home.profile === profile &&
    home.viewport?.id === viewport.id &&
    home.skin?.id === skin
  );
}

// Never redraw a fingerprint-only hit just for a thumbnail. A later check
// or an explicit request can fill it. Checks never supply comparison pixels.
async function original(session: Session, key: string, image?: Image) {
  const { images, browser } = session;
  const saved = images.saved(key);
  if (saved) return saved;
  if (image && !image.fresh) {
    if (!images.available(image.id)) return;
    images.remember(key, image.id);
    return image.id;
  }
  const png = image ? await image.pixels() : await browser.capture();
  const id = image?.id ?? images.savePreview(key, png);
  images.remember(key, id);
  await images.thumbnail(id, png);
  count('previewsPrepared');
  return id;
}

// Unscrolled outlines share the original. Once a finding moves the page,
// save the new position separately and leave other locations on demand.
async function outlines(
  session: Session,
  versionId: string,
  query: Omit<DesignPreviewRequest, 'width'>,
  id: string,
  findings: Finding[],
) {
  const { images, browser } = session;
  const seen = new Set<string>();
  for (const { anchor } of findings) {
    if (seen.size >= 8) break;
    if (!anchor) continue;
    const marked = address(session, versionId, { ...query, file: anchor.file, element: anchor.id });
    if (seen.has(marked) || images.saved(marked)) continue;
    seen.add(marked);
    const marks = await browser.focus(anchor);
    if (!marks.scrolled) images.remember(marked, id, marks);
    else {
      const png = await browser.capture();
      const moved = images.savePreview(marked, png);
      images.remember(marked, moved, marks);
      await images.thumbnail(moved, png);
      break;
    }
  }
}

// A new version has new preview addresses even when every frame input
// matches. Attach the existing picture without loading a browser page.
export function reusePreview(session: Session, at: Target, inputs?: string) {
  if (session.variant) return;
  const { design, screen, state, profile, skin, viewport } = at;
  const { images } = session;
  try {
    const key = address(session, design.versionId, {
      screen: screen.id,
      state: state.id,
      profile,
      skin,
      viewport: viewport.id,
    });
    if (images.saved(key)) return;
    if (!inputs) {
      const page = drawingOf(design, at);
      if (!page.ok) return;
      inputs = surfaceKey(page.payload, viewport, at);
    }
    const id = imageId(session.setup, inputs);
    if (!images.available(id)) return;
    images.remember(key, id);
    if (onHome(at)) images.remember(address(session, design.versionId, { skin }), id);
    count('previewsLinked');
  } catch {
    count('previewFailures');
  }
}

export async function preparePreview(session: Session, at: Target, source: Image | Finding[]) {
  if (session.variant) return;
  const { design, screen, state, profile, skin, viewport } = at;
  const query = { screen: screen.id, state: state.id, profile, skin, viewport: viewport.id };
  const key = address(session, design.versionId, query);
  try {
    session.signal.throwIfAborted();
    const id = await original(session, key, Array.isArray(source) ? undefined : source);
    if (!id) return;
    if (onHome(at)) session.images.remember(address(session, design.versionId, { skin }), id);
    if (Array.isArray(source)) await outlines(session, design.versionId, query, id, source);
  } catch {
    session.signal.throwIfAborted();
    // An optional picture must never discard a verdict or a completed check.
    count('previewFailures');
  }
}

/** Draws a state's picture nobody has asked for yet, so Matrix finds it. One already saved costs nothing;
    each takes its own turn, so a picture somebody is waiting for goes between two of them. */
export async function drawPreview(session: Session, at: Target) {
  if (session.variant) return;
  const { design, screen, state, profile, skin, viewport } = at;
  const query = {
    screen: screen.id,
    state: state.id,
    profile,
    skin,
    viewport: viewport.id,
    width: String(THUMB_WIDTH),
  };
  const key = address(session, design.versionId, query);
  try {
    session.signal.throwIfAborted();
    if (session.images.saved(key)) return;
    reusePreview(session, at);
    if (session.images.saved(key)) return;
    const page = drawingOf(design, at);
    if (!page.ok) return;
    const { id, png } = await session.exclusive(() =>
      capture(session, { payload: page.payload, viewport }, query, key),
    );
    await session.images.thumbnail(id, png);
    if (onHome(at)) session.images.remember(address(session, design.versionId, { skin }), id);
    count('previewsPrepared');
  } catch {
    session.signal.throwIfAborted();
    count('previewFailures');
  }
}
