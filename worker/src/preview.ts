import sharp from 'sharp';
import { checkDesignPreviewRequest, type DesignPreviewRequest } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf } from '../../web/renderer.js';
import { clocked, count, timed } from './meter.js';
import { design } from './inputs.js';
import { address, surface, surfaceKey, type Session } from './surface.js';

type Version = ReturnType<typeof design>;
let recent: { id: string; data: Version } | undefined;
let release: ReturnType<typeof setTimeout> | undefined;

export async function version(wire: Channel, id: string) {
  if (recent?.id !== id) {
    const files = await timed('backend', async () => {
      await wire.send('files');
      return wire.read();
    });
    recent = { id, data: clocked('plan', () => design(files)) };
  }
  clearTimeout(release);
  release = setTimeout(() => {
    recent = undefined;
  }, 15000);
  return recent.data;
}

function first(d: Version, theme: string) {
  const screen = d.screens[0];
  if (!screen) return;
  const state = screen.states.find((s) => s.open === null) ?? screen.states[0];
  const viewport = d.file.viewports.find((v) => v.id === 'desktop') ?? d.file.viewports[0];
  const skin = d.file.skins.find((s) => s.id === theme) ?? d.file.skins[0];
  return { screen, state, profile: screen.profiles[0], viewport, skin };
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
    return { png, marks: undefined };
  }
  // Only a changed scroll position needs its own PNG. Measure on the same
  // surface that will be captured and never store a scrolled comparison side.
  const hash = await session.browser.draw('preview', payload, viewport);
  const anchor = { file: q.file, id: q.element, ...(q.row !== undefined ? { row: Number(q.row) } : {}) };
  const marks = await session.browser.focus(anchor);
  const original = surfaceKey(payload, viewport);
  const name = marks.scrolled ? JSON.stringify(['reveal', original, anchor]) : original;
  const image = await session.images.image(name, session.setup, async () => hash, session.browser.capture, null);
  if (image.hash !== hash) throw new Error('Preview differs from saved surface');
  const png = await image.pixels();
  session.images.remember(key, image.id, marks);
  return { png, marks };
}

export async function preview(wire: Channel, open: () => Promise<Session>, job: unknown[]) {
  const query = checkDesignPreviewRequest(job[2]);
  if (!query.ok || typeof job[1] !== 'string') throw new Error('Invalid preview');
  const session = await open();
  const key = address(session, job[1], query.value);
  let cached = session.images.lookup(key);
  count(cached ? 'previewsReused' : 'previewsDrawn');
  if (!cached) {
    const data = await version(wire, JSON.stringify([job[3], job[1], query.value.direction]));
    const page = location(data, query.value);
    if (!page) return wire.send('missing');
    cached = await session.exclusive(() => capture(session, page, query.value, key));
  }
  const { png, marks } = cached;
  if (marks) await wire.send(marks);
  session.signal.throwIfAborted();
  const width = Number(query.value.width);
  const bytes =
    width >= Buffer.from(png.buffer, png.byteOffset, png.byteLength).readUInt32BE(16)
      ? Buffer.from(png)
      : await timed('scale', () =>
          sharp(png, { limitInputPixels: 8000000 })
            .resize({ width, withoutEnlargement: true })
            .png({ compressionLevel: 2 })
            .toBuffer(),
        );
  if (bytes.length > 20 * 1024 * 1024) throw new Error('Oversize preview');
  await wire.send(bytes.toString('base64'));
}
