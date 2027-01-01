import { coverage, validated, identify, rememberLoad } from './inputs.js';
import { checkDesignAnalysisRequest, type DesignAnalysisRequest } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import {
  checkName,
  drawingOf,
  isBoard,
  loadName,
  profileOf,
  sizedDesign,
  styleName,
  withBoards,
  type Unit,
} from '../../web/renderer.js';
import { preparePreview, reusePreview, version, type Target } from './preview.js';
import { digest } from './digest.js';
import { DrawingFailed } from './chrome.js';
import { surface, surfaceKey, tokensKey, type Open, type Payload, type Session } from './surface.js';
import { measurementKey } from './measurements.js';
import { clocked, count } from './meter.js';
import { openLanes } from './lanes.js';
import { baseline, breakScreen, readyBaseline } from './break.js';

const browser = 'Chromium renderer';
function settings({ design, screen, profile, skin, viewport }: Target) {
  const { skins, viewports } = design.file;
  const wide = viewports.reduce((a, b) => (b.width > a.width ? b : a)).id === viewport.id;
  const colourOnly = skin !== skins[0]?.id;
  // A component's own page is checked, and is no screen: nothing is read of its styles or content.
  const onScreen = !isBoard(screen.id);
  return {
    colourOnly,
    styles: onScreen && wide && profile === screen.profiles[0],
    baseline: onScreen && !colourOnly && profile === profileOf(screen),
  };
}
function loaded({ design, ...at }: Omit<Target, 'skin' | 'viewport'>, reason: string | null) {
  const name = loadName(design, at);
  rememberLoad(name, reason);
  return {
    name,
    browser,
    result: { loads: reason === null, reason: reason?.slice(0, 500) ?? null, findings: [], dropped: 0 },
  };
}
export function checkNames(at: Target, colourOnly: boolean) {
  const options = settings(at);
  const job = { ...at, colourOnly };
  const names = [checkName(at.design, job)];
  if (options.styles && colourOnly === options.colourOnly) names.push(styleName(at.design, job));
  return names;
}

/** What a check keeps for Break UI, read beforehand on another page than the check's. */
export async function readied(reader: Session, at: Target) {
  if (settings(at).baseline) await reader.exclusive(() => readyBaseline(reader, at, at.profile));
}

function batchOf(names: string[], bodies: unknown[], load: ReturnType<typeof loaded>) {
  if (!Array.isArray(bodies) || bodies.length !== names.length) throw new Error('Incomplete measurements');
  const results = names.map((name, i) => ({ name, browser, result: bodies[i] }));
  results.splice(1, 0, load);
  return validated(results);
}

/** Draws the state for its check; the reason it does not load, or null. A sweep takes the picture of it
    first, before Checks can alter the page: only the ordinary fingerprint and that pristine picture
    flow into comparison storage. A comparison may have read the fingerprint and left the picture. */
async function drawCheck(session: Session, at: Target, payload: Payload, sweep: boolean, inputs: string) {
  if (sweep && !session.variant) {
    try {
      const { images } = session;
      const image = await surface(session, payload, at.viewport, 'analysis', inputs);
      const shown = image.fresh || !images.available(image.id);
      if (shown) await images.thumbnail(image.id, await image.pixels());
      await preparePreview(session, at, image);
      if (shown) {
        count('sharedDrawings');
        return null;
      }
    } catch {
      session.signal.throwIfAborted();
      count('fingerprintsDeferred');
    }
  }
  // A component's page has content of its own: beside a screen's, neither is sent anew each time.
  const side = isBoard(at.screen.id) ? 'part' : 'analysis';
  return (await session.browser.draw(side, payload, at.viewport, true)) || null;
}

// Other states' results are never affected by a change this one cannot read, but a content value may
// change without any difference in the frame. Reuse results where every input of it and the mode match.
export async function measure(session: Session, at: Target, colourOnly: boolean, sweep: boolean) {
  const { design, state, profile, viewport } = at;
  const page = clocked('payload', () => drawingOf(design, at));
  if (!page.ok) return validated([loaded(at, page.reason)]);
  const options = settings(at);
  const names = checkNames(at, colourOnly);
  const wanted = { colourOnly, styles: names.length === 2, baseline: options.baseline };
  const inputs = clocked('payload', () => surfaceKey(page.payload, viewport, at));
  const slot = digest(
    JSON.stringify([session.setup, profile, state.id, viewport.id, wanted, inputs, tokensKey(page.payload)]),
  );
  const cache = session.images.checks;
  const saved = cache.get(slot, (bodies) => batchOf(names, bodies, loaded(at, null)));
  if (saved) {
    reusePreview(session, at, inputs);
    count('checksReused');
    return saved;
  }
  const failure = await drawCheck(session, at, page.payload, sweep, inputs);
  if (failure !== null) return validated([loaded(at, failure)]);
  const answer = await session.browser.inspect('check', wanted);
  if (answer.reason !== null) throw new DrawingFailed('Check failed');
  const { findings, dropped } = answer;
  const bodies: unknown[] = [{ loads: true, reason: null, findings, dropped }];
  if (answer.styles) bodies.push(answer.styles);
  if (answer.baseline) {
    const stamp = await identify(session, at, profile);
    await baseline(session, at, measurementKey(session, stamp, state.id, inputs), answer.baseline);
  }
  const batch = batchOf(names, bodies, loaded(at, null));
  if (answer.previewReady) await preparePreview(session, at, findings);
  cache.put(slot, bodies);
  return batch;
}

/** The design with the pages of its sampled components as its screens (web's boards.ts). */
export async function withParts(session: Session, design: Unit['to']['design']) {
  return withBoards(design, await session.browser.read(design, 'boards'));
}

function screenOf(design: Unit['to']['design'], id: string) {
  const screen = design.screens.find((s) => s.id === id);
  if (!screen) throw new Error('Missing screen');
  return { design, screen };
}

export async function run(session: Session, design: Unit['to']['design'], q: DesignAnalysisRequest) {
  const data = isBoard(q.screen) ? await session.exclusive(() => withParts(session, design)) : design;
  const at = screenOf(data, q.screen);
  const { screen } = at;
  if (q.kind === 'board') return board(session, at, q);
  const profile = q.profile;
  if (!profile || !screen.profiles.includes(profile)) throw new Error('Missing profile');
  if (q.kind === 'coverage') {
    const reasons = await coverage(session, at, profile);
    return validated(screen.states.map((state, i) => loaded({ ...at, state, profile }, reasons[i]!)));
  }
  return session.exclusive(async () => {
    const state = screen.states.find((s) => s.id === q.state);
    const viewport = data.file.viewports.find((v) => v.id === q.viewport);
    const skin = data.file.skins.find((s) => s.id === q.skin);
    if (!state || !viewport || !skin) throw new Error('Missing place');
    return measure(session, { ...at, profile, state, viewport, skin: skin.id }, !!q.colourOnly, false);
  });
}
export async function analysis(wire: Channel, open: Open, job: unknown[]) {
  const query = checkDesignAnalysisRequest(job[2]);
  if (!query.ok) throw new Error('Invalid request');
  const read = await version(wire, JSON.stringify([job[3], job[1], job[4]]));
  const data = sizedDesign(read, query.value.largestText);
  await wire.send(
    query.value.kind === 'break'
      ? await breakScreen(await openLanes(open), screenOf(data, query.value.screen), wire)
      : await run(await open(), data, query.value),
  );
}

async function board(
  session: Session,
  { design, screen }: Pick<Target, 'design' | 'screen'>,
  q: DesignAnalysisRequest,
) {
  const { width, height, profile, skin, conditions, fixture } = q;
  const state = screen.states.find((s) => s.id === q.state);
  if (!width || !height || !state || !profile || !skin) throw new Error('Missing place');
  const page = drawingOf(design, { screen, state, profile, skin, fixture, conditions });
  if (!page.ok) throw new Error('Invalid view');
  return session.exclusive(async () => {
    if (await session.browser.draw('board', page.payload, { width, height }, true))
      throw new Error('Page failed to load');
    const found = await session.browser.inspect('look');
    return { results: [], marks: found.map(({ rule, anchors, copy }) => ({ rule, anchors, copy })) };
  });
}
