/* Ask for marks on the exact fixture visible on the board. */
import { analyse } from '../analysis.js';
import type { DesignResults } from '@beetle-design/contracts';
import type { Size } from '../changed/eyes.js';
import { anchorKey } from '../../../../frame/protocol.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Design, Look } from '../model.js';
export type Seen = ReadonlyMap<string, NonNullable<DesignResults['marks']>[number]>;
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
    void analyse(
      design,
      {
        kind: 'board',
        screen: view.screen.id,
        state: view.state.id,
        skin: view.skin,
        profile: view.profile,
        width,
        height,
        ...(view.fixture && { fixture: view.fixture }),
        ...(view.conditions && { conditions: view.conditions }),
      },
      signal,
    )
      .then(
        ({ marks }) =>
          new Map(marks?.map((mark) => [[mark.rule, ...mark.anchors.map(anchorKey).sort()].join('|'), mark])),
      )
      .catch(() => NOTHING)
      .then((seen) => {
        if (!signal.aborted) setAnswer({ key, seen });
      });
    return () => controller.abort();
  }, [design, key, width, height]);
  return answer && answer.key === key ? answer.seen : undefined;
}
