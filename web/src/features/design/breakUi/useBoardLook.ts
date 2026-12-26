/* Which problems the page on the board has, asked of a hidden check page drawing the same thing: a
   mark goes only where the break is there to see. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { lookKey, type LookFinding } from '../../../../frame/protocol.js';
import { background } from '../background.js';
import { Bench, type Size } from '../breaking/bench.js';
import { drawingOf, type Design, type Look } from '../model.js';

/** By `lookKey`. */
export type Seen = ReadonlyMap<string, LookFinding>;

const NOTHING: Seen = new Map();

/** Undefined until the view asked for has been looked at; `what` undefined asks nothing. */
export function useBoardLook(design: Design, what: Look | undefined, size: Size): Seen | undefined {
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
  useEffect(() => {
    const view = asked.current;
    if (!view) return;
    const controller = new AbortController();
    const { signal } = controller;
    void background(
      'preview',
      Bench,
      async (bench) => {
        const drawing = drawingOf(design, view);
        if (!drawing.ok || (await bench.load(drawing.payload, { width, height })) !== null) return NOTHING;
        return new Map((await bench.look()).map((found) => [lookKey(found), found]));
      },
      signal,
    )
      .catch(() => NOTHING)
      .then((seen) => {
        if (!signal.aborted) setAnswer({ key, seen });
      });
    return () => controller.abort();
  }, [design, key, width, height]);
  return answer && answer.key === key ? answer.seen : undefined;
}
