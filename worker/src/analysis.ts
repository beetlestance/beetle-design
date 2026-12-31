import { coverage, validated, identify } from './inputs.js';
import { checkDesignAnalysisRequest, type DesignAnalysisRequest } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf, isBoard, profileOf, sizedDesign, withBoards, type Unit } from '../../web/renderer.js';
import { preparePreview, reusePreview, version, type Target } from './preview.js';
import { digest } from './digest.js';
import { DrawingFailed } from './chrome.js';
import { surface, surfaceKey, tokensKey, type Open, type Payload, type Session } from './surface.js';
import { measurementKey } from './measurements.js';
import { clocked, count } from './meter.js';
import { openLanes } from './lanes.js';
import { baseline, breakScreen } from './break.js';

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
function loaded(stamp: string, id: string, reason: string | null) {
  return {
    name: ['c', stamp, id, 'load'].join('|'),
    browser,
    result: { loads: reason === null, reason: reason?.slice(0, 500) ?? null, findings: [], dropped: 0 },
  };
}
export function checkNames(at: Target, stamp: string, colourOnly: boolean) {
  const { state, skin, viewport } = at;
  const options = settings(at);
  const suffix = [stamp, state.id, skin, viewport.id, colourOnly ? 'colour' : ''].join('|');
  const names = ['c|' + suffix];
  if (options.styles && colourOnly === options.colourOnly) names.push('u|' + suffix);
  return names;
}

function batchOf(names: string[], bodies: unknown[], load: ReturnType<typeof loaded>) {
  if (!Array.isArray(bodies) || bodies.length !== names.length) throw new Error('Incomplete measurements');
  const results = names.map((name, i) => ({ name, browser, result: bodies[i] }));
  results.splice(1, 0, load);
  return validated(results);
}

// On a first save, or when comparison skipped a combination, prepare the
// next comparison side before Checks can alter the page. Only the ordinary
// fingerprint and pristine capture flow into comparison storage.
async function drawCheck(session: Session, at: Target, payload: Payload, sweep: boolean, inputs: string) {
  if (sweep && !session.variant) {
    try {
      const image = await surface(session, payload, at.viewport, 'analysis', inputs);
      await preparePreview(session, at, image);
      if (image.fresh) {
        count('sharedDrawings');
        return;
      }
    } catch {
      session.signal.throwIfAborted();
      count('fingerprintsDeferred');
    }
  }
  if (await session.browser.draw('analysis', payload, at.viewport, true))
    throw new DrawingFailed('Page failed to load');
}

// A screen stamp also covers sibling states and other viewports. Only reuse
// results when every input consumed by this frame and its check mode match.
export async function measure(session: Session, at: Target, colourOnly: boolean, sweep: boolean) {
  const { design, state, profile, viewport } = at;
  const stamp = await identify(session, at, profile);
  const page = clocked('payload', () => drawingOf(design, at));
  if (!page.ok) throw new Error('Missing drawing');
  const options = settings(at);
  const names = checkNames(at, stamp, colourOnly);
  const load = loaded(stamp, state.id, null);
  const wanted = { colourOnly, styles: names.length === 2, baseline: options.baseline };
  const inputs = clocked('payload', () => surfaceKey(page.payload, viewport, at));
  const slot = digest(
    JSON.stringify([session.setup, profile, state.id, viewport.id, wanted, inputs, tokensKey(page.payload)]),
  );
  const cache = session.images.checks;
  const saved = cache.get(slot, (bodies) => batchOf(names, bodies, load));
  if (saved) {
    reusePreview(session, at, inputs);
    count('checksReused');
    return saved;
  }
  await drawCheck(session, at, page.payload, sweep, inputs);
  const answer = await session.browser.inspect('check', wanted);
  if (answer.reason !== null) throw new DrawingFailed('Check failed');
  const { findings, dropped } = answer;
  const bodies: unknown[] = [{ loads: true, reason: null, findings, dropped }];
  if (answer.styles) bodies.push(answer.styles);
  if (answer.baseline) await baseline(session, at, measurementKey(session, stamp, state.id, inputs), answer.baseline);
  const batch = batchOf(names, bodies, load);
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
    const { stamp, reasons } = await coverage(session, at, profile);
    return validated(screen.states.map((state, i) => loaded(stamp, state.id, reasons[i]!)));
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
