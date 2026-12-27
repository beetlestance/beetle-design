import sharp from 'sharp';
import { checkDesignPreviewRequest, type DesignPreviewRequest } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf } from '../../web/renderer.js';
import { design } from './compare.js';
import { address, surface, type Session } from './surface.js';

type Version = ReturnType<typeof design>;
let recent: { id: string; data: Version } | undefined;
let release: ReturnType<typeof setTimeout> | undefined;

async function version(wire: Channel, id: string) {
  if (recent?.id !== id) {
    await wire.send('files');
    recent = { id, data: design(await wire.read()) };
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

export async function preview(wire: Channel, open: () => Promise<Session>, job: unknown[]) {
  const query = checkDesignPreviewRequest(job[2]);
  if (!query.ok || typeof job[1] !== 'string') throw new Error('Invalid preview');
  const session = await open();
  const key = address(session, job[1], query.value);
  let png = session.images.lookup(key);
  if (!png) {
    const data = await version(wire, JSON.stringify([job[3], job[1], query.value.direction]));
    const page = location(data, query.value);
    if (!page) return wire.send('missing');
    png = await session.exclusive(async () => {
      const image = await surface(session, page.payload, page.viewport, 'preview');
      const pixels = await image.pixels();
      session.images.remember(key, image.id);
      return pixels;
    });
  }
  session.signal.throwIfAborted();
  const width = Number(query.value.width);
  const bytes =
    width >= Buffer.from(png.buffer, png.byteOffset, png.byteLength).readUInt32BE(16)
      ? Buffer.from(png)
      : await sharp(png, { limitInputPixels: 8000000 })
          .resize({ width, withoutEnlargement: true })
          .png({ compressionLevel: 2 })
          .toBuffer();
  if (bytes.length > 20 * 1024 * 1024) throw new Error('Oversize preview');
  await wire.send(bytes.toString('base64'));
}
