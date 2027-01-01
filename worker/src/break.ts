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
type Drawn = Parameters<Parameters<Bench['page']>[3]>[0];
type Saved = { findings: Awaited<ReturnType<Drawn['look']>>; rects: Awaited<ReturnType<Drawn['rects']>> };
const saved = measurements(4 * 1024 * 1024);
const contents = new WeakMap<Screen['screen'], WeakRef<ScreenContent>>();
/** The screens read last stay: a sweep has several going, and comes back to each for every state. */
const recent: ScreenContent[] = [];
const RECENT = 6;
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
  recent.push(value);
  if (recent.length > RECENT) recent.shift();
  return value;
}
/** Reads what `baseline` needs of a screen. The page it is read on must be handed the whole version, so a
    sweep reads every screen on one. */
export async function readyBaseline(session: Session, at: Unit['to'], profile: string) {
  await identify(session, at, profile);
  await content(session, at);
}
export async function baseline(session: Session, at: Unit['to'], key: string, findings: Saved['findings']) {
  const c = await content(session, at);
  const anchors = [...c.at]
    .filter(([name]) => c.states.get(name) === at.state)
    .flatMap(([, chains]) => chains.flatMap((chain) => chain.slice(0, 1)));
  const rects = anchors.length ? await session.browser.inspect('rects', anchors) : {};
  saved.put(key, { findings, rects });
}

/** The sessions not at work, handed out in the order they are asked for. */
function crew(sessions: readonly Session[]) {
  const free = [...sessions];
  const waiting: ((session: Session) => void)[] = [];
  return {
    spare: () => sessions.length > 1 && free.length > 0,
    take: () => {
      const session = free.shift();
      return session ? Promise.resolve(session) : new Promise<Session>((give) => waiting.push(give));
    },
    give: (session: Session) => {
      const next = waiting.shift();
      if (next) next(session);
      else free.push(session);
    },
  };
}

const kept = (saved: Saved): Drawn => ({
  look: async () => saved.findings,
  rects: async () => saved.rects,
  explain: async (): Promise<never> => {
    throw new Error('A kept page cannot be explained');
  },
});
const shownOn = (session: Session): Drawn => ({
  look: () => session.browser.inspect('look'),
  rects: (anchors) => session.browser.inspect('rects', anchors),
  explain: (wanted) => session.browser.inspect('explain', wanted),
});

// A drawing owns its page until everything about it is asked. Between drawings
// the page is released to previews and comparisons.
function pages(sessions: readonly Session[], stamp: string) {
  const { take, give, spare } = crew(sessions);
  const [any] = sessions as [Session, ...Session[]];
  // Once one page has failed, those waiting for one are not drawn.
  let failed: { error: unknown } | undefined;
  const bench: Bench = {
    spare,
    async page(payload, size, original, task) {
      any.signal.throwIfAborted();
      const { conditions, ...plain } = payload;
      const body =
        original && !conditions?.length && saved.get(measurementKey(any, stamp, original, surfaceKey(plain, size)));
      count(body ? 'baselinesReused' : original ? 'baselines' : 'fixtures');
      if (body) return { answer: await task(kept(JSON.parse(body) as Saved)) };
      const session = await take();
      try {
        if (failed) throw failed.error;
        session.signal.throwIfAborted();
        return await session.exclusive(() =>
          // From its drawing until the last thing asked about it.
          timed('break.' + (original ? 'baseline' : 'fixture'), async () => {
            const failure = await session.browser.draw('break', payload, size, true);
            return failure ? { failure } : { answer: await task(shownOn(session)) };
          }),
        );
      } catch (error) {
        failed ??= { error };
        throw error;
      } finally {
        give(session);
      }
    },
  };
  return bench;
}

/** `sessions` hold one page each; as many pages are drawn at once as there are sessions. */
export async function breakScreen(sessions: readonly Session[], at: Screen, wire?: Channel) {
  const { design, screen } = at;
  const [session] = sessions as [Session, ...Session[]];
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
  const bench = pages(sessions, stamp);
  // Results are kept per text size; the drawings kept above are the same at every one.
  const name = 'b|' + stamp + textSuffix(design);
  const snapshot = () => validated([{ name, browser: 'Chromium renderer', result: { ...result } }]);
  let writing = false;
  // Only what changed is sent. Meanwhile the empty lines say that the run is at work (main.ts).
  let sent = '';
  const timer = setInterval(() => {
    if (!wire || writing || session.signal.aborted) return;
    const now = JSON.stringify(result);
    if (now === sent) return;
    writing = true;
    void Promise.resolve()
      .then(() => wire.send({ progress: snapshot() }))
      .then(() => {
        sent = now;
      })
      .catch(() => clearInterval(timer))
      .finally(() => {
        writing = false;
      });
  }, 1000);
  try {
    await runScreen(design, screen, fields, {
      bench,
      stopped: () => session.signal.aborted,
      update: (change) => Object.assign(result, change),
    });
    session.signal.throwIfAborted();
    result.state = 'done';
    return validated([{ name, browser: 'Chromium renderer', result }]);
  } finally {
    clearInterval(timer);
  }
}
