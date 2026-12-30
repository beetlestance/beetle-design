import type { Channel } from '@beetle-design/contracts/render';
import {
  perState,
  profileOf,
  runScreen,
  textSuffix,
  type Control,
  type Run,
  type ScreenContent,
  type Unit,
} from '../../web/renderer.js';
import { measurements, measurementKey } from './measurements.js';
import { surfaceKey, type Session } from './surface.js';
import { count, timed } from './meter.js';
import { identify, validated } from './inputs.js';

type Screen = Pick<Unit['to'], 'design' | 'screen'>;
type Bench = Control['bench'];
type Saved = { findings: Awaited<ReturnType<Bench['look']>>; rects: Awaited<ReturnType<Bench['rects']>> };
const saved = measurements(4 * 1024 * 1024);
const contents = new WeakMap<Screen['screen'], WeakRef<ScreenContent>>();
const reading = new WeakMap<Screen['screen'], Promise<ScreenContent>>();
async function content(session: Session, at: Screen) {
  const previous = contents.get(at.screen)?.deref();
  if (previous) return previous;
  // Two baseline checks may arrive together. Their screen index is identical.
  const pending = reading.get(at.screen);
  if (pending) return pending;
  const next = readContent(session, at);
  reading.set(at.screen, next);
  try {
    return await next;
  } finally {
    reading.delete(at.screen);
  }
}
async function readContent(session: Session, { design, screen }: Screen) {
  const c = await session.browser.read(design, 'content', screen.id);
  const states = new Map(c.states.map(([k, s]) => [k, screen.states.find((state) => state.id === s.id)!]));
  const read = { ...c, states, at: new Map(c.at), alike: new Map(c.alike), navigation: new Set(c.navigation) };
  const value = perState(design, screen, profileOf(screen), read);
  contents.set(screen, new WeakRef(value));
  return value;
}
export async function baseline(session: Session, at: Unit['to'], key: string, findings: Saved['findings']) {
  const c = await content(session, at);
  const anchors = [...c.at]
    .filter(([name]) => c.states.get(name) === at.state)
    .flatMap(([, chains]) => chains.flatMap((chain) => chain.slice(0, 1)));
  const rects = anchors.length ? await session.browser.inspect('rects', anchors) : {};
  saved.put(key, { findings, rects });
}

// A fixture owns the frame until look, rects and explanation are complete.
// Between fixtures release it to previews and comparisons.
function latch() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function pages(session: Session, stamp: string) {
  let release = () => {};
  let cached: Saved | undefined;
  let current: Promise<void> = Promise.resolve();
  const bench: Bench = {
    async load(payload, size, original) {
      release();
      await current;
      session.signal.throwIfAborted();
      const { conditions, ...plain } = payload;
      const body =
        original && !conditions?.length && saved.get(measurementKey(session, stamp, original, surfaceKey(plain, size)));
      cached = body ? (JSON.parse(body) as Saved) : undefined;
      const kind = original ? 'baseline' : 'fixture';
      count(cached ? 'baselinesReused' : `${kind}s`);
      let failure: string | null = null;
      const ready = latch();
      const end = latch();
      release = () => end.resolve();
      current = session
        .exclusive(() =>
          // From its drawing until the last thing asked about it.
          timed('break.' + kind, async () => {
            if (!cached) failure = (await session.browser.draw('break', payload, size, true)) || null;
            ready.resolve();
            await end.promise;
          }),
        )
        .catch((error) => ready.reject(error));
      await ready.promise;
      return failure;
    },
    async look() {
      return cached?.findings ?? session.browser.inspect('look');
    },
    async rects(anchors) {
      return cached?.rects ?? session.browser.inspect('rects', anchors);
    },
    async explain(wanted) {
      return session.browser.inspect('explain', wanted);
    },
  };
  return { bench, close: () => release() };
}

export async function breakScreen(session: Session, at: Screen, wire?: Channel) {
  const { design, screen } = at;
  const [stamp, fields] = await session.exclusive(
    async () => [await identify(session, at, profileOf(screen)), await content(session, at)] as const,
  );
  const result: Run = {
    state: 'running',
    fields: 0,
    done: 0,
    findings: [],
    held: [],
    unseen: [],
    unknown: [],
    worst: {},
    reason: null,
  };
  const page = pages(session, stamp);
  // Results are kept per text size; the drawings kept above are the same at every one.
  const name = 'b|' + stamp + textSuffix(design);
  const snapshot = () => validated([{ name, browser: 'Chromium renderer', result: { ...result } }]);
  let writing = false;
  const timer = setInterval(() => {
    if (!wire || writing || session.signal.aborted) return;
    writing = true;
    void Promise.resolve()
      .then(() => wire.send({ progress: snapshot() }))
      .catch(() => clearInterval(timer))
      .finally(() => {
        writing = false;
      });
  }, 1000);
  try {
    await runScreen(design, screen, fields, {
      bench: page.bench,
      stopped: () => session.signal.aborted,
      update: (change) => Object.assign(result, change),
    });
    session.signal.throwIfAborted();
    result.state = 'done';
    return validated([{ name, browser: 'Chromium renderer', result }]);
  } finally {
    clearInterval(timer);
    page.close();
  }
}
