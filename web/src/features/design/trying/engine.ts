/* Trying content on one screen: each field's values, one at a time over the page as designed, at the
   narrowest and the widest viewport. What breaks is cut down by halving to the smallest size that
   does. Everything else on the page stays as it is, so the value is what broke it. */
import type { Viewport } from '../checkStore.js';
import { drawingOf, type Design, type ScreenDef } from '../model.js';
import { doesNotLoad, keysOf, problemsOf, withStage, type Break, type Problem } from './breaks.js';
import { fieldsOf, type Field } from './fields.js';
import { TryFrame, type Looked } from './TryFrame.js';
import { unknownIn, valuesOf, withValue, type Value } from './values.js';

export interface Run {
  state: 'waiting' | 'running' | 'done' | 'stopped' | 'failed';
  fields: number;
  total: number;
  done: number;
  /** Fields whose every value was tried. */
  fieldsDone: number;
  /** What is tried now. */
  now: string;
  breaks: Break[];
  /** Limits in the schema that are not understood: "user.name: pattern". */
  unknown: string[];
  /** Fields the screen did not show with any value, so nothing is known of them. */
  unseen: string[];
  reason: string | null;
}

export interface Control {
  stopped: () => boolean;
  update: (change: Partial<Run>) => void;
  /** `close` is called if the run is stopped, so a page that is not answering is not waited for. */
  onStop: (close: () => void) => void;
}

/** The content a screen is tried over: `ideal`, else its first profile. */
export const profileOf = (screen: ScreenDef) =>
  screen.profiles.includes('ideal') ? 'ideal' : (screen.profiles[0] ?? 'ideal');

/** The narrowest and the widest; one when they are the same. */
function endsOf(viewports: readonly Viewport[]): Viewport[] {
  const sorted = [...viewports].sort((a, b) => a.width - b.width);
  const ends = [sorted[0], sorted.at(-1)].filter((v) => v !== undefined);
  return ends[0] === ends[1] ? ends.slice(0, 1) : ends;
}

interface Bench {
  design: Design;
  screen: ScreenDef;
  frame: TryFrame;
  control: Control;
  /** Fields that were on the page at least once. */
  seen: Set<Field>;
}

function look(
  { design, screen, frame }: Bench,
  field: Field,
  value?: Value,
  size?: number,
): Promise<Looked> | undefined {
  const profile = profileOf(screen);
  const drawing = drawingOf(design, { screen, state: field.state, profile, skin: design.file.skins[0]?.id ?? '' });
  if (!drawing.ok) throw new Error(drawing.reason);
  const { payload } = drawing;
  const fixture = value ? withValue(design.schema, payload.fixture, field, value, size) : payload.fixture;
  return fixture && frame.look({ ...payload, fixture }, field);
}

type Before = ReadonlySet<string>;

/** What is wrong with a value that the page as designed does not have. */
async function wrong(bench: Bench, before: Before, field: Field, value: Value, size?: number): Promise<Problem[]> {
  const looked = await look(bench, field, value, size);
  if (!looked) return [];
  if (!looked.loads || looked.subject) bench.seen.add(field);
  if (!looked.loads) return [doesNotLoad(looked.reason)];
  return problemsOf(looked.subject, looked.findings, before);
}

interface Smallest {
  problem: Problem;
  size: number;
  /** The largest size without the problem. */
  fits: number;
}

/** Halves between a size that is fine and one that is not. */
async function shrink(
  sizes: { fine: number; breaks: number; problem: Problem },
  wrongAt: (size: number) => Promise<Problem | undefined>,
  stopped: () => boolean,
): Promise<Smallest | undefined> {
  let { fine, breaks, problem } = sizes;
  while (breaks - fine > 1) {
    if (stopped()) return undefined;
    const middle = Math.floor((fine + breaks) / 2);
    const found = await wrongAt(middle);
    if (found) [breaks, problem] = [middle, found];
    else fine = middle;
  }
  return { problem, size: breaks, fits: fine };
}

const isError = (p: Problem) => p.severity === 'error';

type Found = { problem: Problem; size: number | undefined; fits: number | undefined };

/** The first thing to go wrong, and when that is only a warning, also where it becomes an error. */
async function tryValue(bench: Bench, before: Before, field: Field, value: Value): Promise<Found[]> {
  const { stopped } = bench.control;
  const at = (size: number) => wrong(bench, before, field, value, size);
  if (!value.size) return (await at(0)).slice(0, 1).map((problem) => ({ problem, size: undefined, fits: undefined }));
  const { min, max } = value.size;
  const [worst, ...others] = await at(max);
  if (!worst) return [];
  const [least] = await at(min);
  const any = async (size: number) => (await at(size))[0];
  const first = least
    ? { problem: least, size: min, fits: undefined }
    : await shrink({ fine: min, breaks: max, problem: worst }, any, stopped);
  if (!first) return [];
  const error = [worst, ...others].find(isError);
  if (!error || isError(first.problem)) return [first];
  const errorAt = async (size: number) => (await at(size)).find(isError);
  const then = await shrink({ fine: first.size, breaks: max, problem: error }, errorAt, stopped);
  // Both say the size that has nothing wrong at all.
  return then ? [first, { ...then, fits: first.fits }] : [first];
}

export async function tryScreen(design: Design, screen: ScreenDef, control: Control): Promise<void> {
  const fields = fieldsOf(design, screen);
  const plan = fields.map((field) => ({ field, values: valuesOf(field) }));
  const total = plan.reduce((n, p) => n + p.values.length, 0);
  const unknown = fields.flatMap((f) => unknownIn(f).map((key) => `${f.name}: ${key}`));
  control.update({ state: 'running', fields: fields.length, total, unknown });
  const seen = new Set<Field>();
  const benches = endsOf(design.file.viewports).map((v) => ({ design, screen, control, seen, frame: new TryFrame(v) }));
  control.onStop(() => benches.forEach((bench) => bench.frame.close()));
  let breaks: Break[] = [];
  const unseen: string[] = [];
  let done = 0;
  try {
    for (const { field, values } of plan) {
      if (control.stopped()) return;
      const befores = await Promise.all(benches.map((bench) => asDesigned(bench, field)));
      for (const value of values) {
        if (control.stopped()) return;
        control.update({ now: `${field.name}, ${value.label}` });
        const found = await Promise.all(benches.map((b, i) => tryValue(b, befores[i] as Before, field, value)));
        benches.forEach(({ frame: { viewport } }, i) => {
          for (const { problem, ...sizes } of found[i] ?? [])
            breaks = withStage(breaks, { ...problem, ...sizes, field, value, viewport });
        });
        done += 1;
        control.update({ done, breaks });
      }
      if (values.length > 0 && !seen.has(field)) unseen.push(field.name);
      control.update({ unseen: [...unseen], fieldsDone: plan.findIndex((p) => p.field === field) + 1 });
    }
  } finally {
    for (const { frame } of benches) frame.close();
  }
}

/** What the page has before anything is changed. */
async function asDesigned(bench: Bench, field: Field): Promise<Before> {
  const looked = await look(bench, field);
  if (!looked?.loads) throw new Error(`The screen does not load as it is: ${looked?.reason ?? 'no content'}`);
  return keysOf(looked.findings);
}
