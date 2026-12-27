import { validated, identify } from './inputs.js';
import { checkDesignAnalysisRequest, type DesignAnalysisRequest } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { drawingOf, profileOf, type Unit, type Drawing } from '../../web/renderer.js';
import { version } from './preview.js';
import { measurements, measurementKey } from './measurements.js';
import { clocked, count } from './meter.js';
import { type Session } from './surface.js';
import { baseline, breakScreen } from './break.js';

type Target = Unit['to'] & { profile: string; skin: string; viewport: Drawing['viewport'] };

const browser = 'Chromium renderer';
function settings({ design, screen, profile, skin, viewport }: Target) {
  const { skins, viewports } = design.file;
  const wide = viewports.reduce((a, b) => (b.width > a.width ? b : a)).id === viewport.id;
  const colourOnly = skin !== skins[0]?.id;
  return {
    wide,
    colourOnly,
    styles: wide && profile === screen.profiles[0],
    baseline: !colourOnly && profile === profileOf(screen),
  };
}
function loaded(stamp: string, id: string, reason: string | null) {
  return {
    name: ['c', stamp, id, 'load'].join('|'),
    browser,
    result: { loads: reason === null, reason: reason?.slice(0, 500) ?? null, findings: [], dropped: 0 },
  };
}
const recent = measurements(2 * 1024 * 1024);
async function measure(session: Session, at: Target, colourOnly: boolean, fresh: boolean) {
  const { design, state, profile, skin, viewport } = at;
  const stamp = await identify(session, at, profile);
  const page = clocked('payload', () => drawingOf(design, at));
  if (!page.ok) throw new Error('Missing drawing');
  const key = measurementKey(session, stamp, state.id, page.payload, viewport);
  const slot = key + '|' + viewport.id + '|' + colourOnly;
  const saved = recent.get(slot);
  if (saved) {
    count('checksReused');
    return validated(JSON.parse(saved));
  }
  if (!fresh && (await session.browser.draw('analysis', page.payload, viewport, true)))
    throw new Error('Page failed to load');
  const options = settings(at);
  const styles = options.styles && colourOnly === options.colourOnly;
  const answer = await session.browser.inspect('check', { colourOnly, styles, baseline: options.baseline });
  if (answer.reason !== null) throw new Error('Check failed');
  const suffix = [stamp, state.id, skin, viewport.id, colourOnly ? 'colour' : ''].join('|');
  const { findings, dropped } = answer;
  const results: unknown[] = [
    { name: 'c|' + suffix, browser, result: { loads: true, reason: null, findings, dropped } },
    loaded(stamp, state.id, null),
  ];
  if (answer.styles) results.push({ name: 'u|' + suffix, browser, result: answer.styles });
  if (answer.baseline) await baseline(session, at, key, answer.baseline);
  const batch = validated(results);
  recent.put(slot, batch.results);
  return batch;
}

export async function together(session: Session, unit: Unit, drawing: Drawing) {
  const at = { ...unit.to, profile: unit.profile, skin: unit.skin, viewport: drawing.viewport };
  const { colourOnly, wide } = settings(at);
  if (colourOnly && !wide) return;
  // The verdict is ready. Leave this optional measurement for the save sweep
  // or an explicit request if someone is already waiting for the browser.
  if (session.requested()) {
    count('checksDeferred');
    return;
  }
  return measure(session, at, colourOnly, true);
}

export async function run(session: Session, data: Unit['to']['design'], q: DesignAnalysisRequest, wire?: Channel) {
  const screen = data.screens.find((s) => s.id === q.screen);
  if (!screen) throw new Error('Missing screen');
  const at = { design: data, screen };
  if (q.kind === 'break') return breakScreen(session, at, wire);
  if (q.kind === 'board') return board(session, at, q);
  const profile = q.profile;
  if (!profile || !screen.profiles.includes(profile)) throw new Error('Missing profile');
  return session.exclusive(async () => {
    if (q.kind === 'coverage') {
      const stamp = await identify(session, at, profile);
      await session.browser.inspect('select', data);
      const reasons = await session.browser.inspect('coverage', screen.id, profile);
      return validated(screen.states.map((state, i) => loaded(stamp, state.id, reasons[i]!)));
    }
    const state = screen.states.find((s) => s.id === q.state);
    const viewport = data.file.viewports.find((v) => v.id === q.viewport);
    const skin = data.file.skins.find((s) => s.id === q.skin);
    if (!state || !viewport || !skin) throw new Error('Missing place');
    return measure(session, { ...at, profile, state, viewport, skin: skin.id }, !!q.colourOnly, false);
  });
}
export async function analysis(wire: Channel, open: () => Promise<Session>, job: unknown[]) {
  const query = checkDesignAnalysisRequest(job[2]);
  if (!query.ok) throw new Error('Invalid request');
  const data = await version(wire, JSON.stringify([job[3], job[1], job[4]]));
  const session = await open();
  const answer = await run(session, data, query.value, wire);
  await wire.send(answer);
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
