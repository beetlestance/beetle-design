/* Which problems the page on the board has, asked of a hidden check page drawing the same thing: a
   mark goes only where the break is there to see. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { lookKey, type LookFinding } from '../../../../frame/protocol.js';
import { Bench, type Size } from '../breaking/bench.js';
import { drawingOf, type Design, type Look } from '../model.js';

/** By `lookKey`. */
export type Seen = ReadonlyMap<string, LookFinding>;

const NOTHING: Seen = new Map();

/** One page is asked one thing at a time; a view left before its turn is not looked at. */
function lookQueue() {
  let bench: Bench | undefined;
  let last: Promise<unknown> = Promise.resolve();
  let wanted = '';
  const close = () => {
    bench?.close();
    bench = undefined;
  };
  const look = async (design: Design, what: Look, size: Size): Promise<Seen> => {
    const drawing = drawingOf(design, what);
    if (!drawing.ok) return NOTHING;
    bench ??= new Bench();
    if ((await bench.load(drawing.payload, size)) !== null) return NOTHING;
    return new Map((await bench.look()).map((found) => [lookKey(found), found]));
  };
  const ask = (key: string, run: () => Promise<Seen>, told: (seen: Seen) => void) => {
    wanted = key;
    last = last.then(async () => {
      if (wanted !== key) return;
      try {
        told(await run());
      } catch {
        // No answer: nothing is marked, and the next view starts with a new page.
        close();
        told(NOTHING);
      }
    });
  };
  return { look, ask, close };
}

/** Undefined until the view asked for has been looked at; `what` undefined asks nothing. */
export function useBoardLook(design: Design, what: Look | undefined, size: Size): Seen | undefined {
  const queue = useMemo(lookQueue, []);
  const [answer, setAnswer] = useState<{ key: string; seen: Seen }>();
  const { width, height } = size;
  // A thousand rows are not written out again on every render.
  const content = useMemo(() => JSON.stringify(what?.fixture), [what?.fixture]);
  const key = what
    ? JSON.stringify([
        design.versionId,
        what.screen.id,
        what.state.id,
        what.profile,
        what.skin,
        what.conditions,
        content,
        width,
        height,
      ])
    : '';
  const asked = useRef(what);
  asked.current = what;
  useEffect(() => queue.close, [queue]);
  useEffect(() => {
    const view = asked.current;
    if (!view) return;
    queue.ask(
      key,
      () => queue.look(design, view, { width, height }),
      (seen) => setAnswer({ key, seen }),
    );
  }, [queue, design, key, width, height]);
  return answer && answer.key === key ? answer.seen : undefined;
}
