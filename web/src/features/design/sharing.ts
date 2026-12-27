/* What a frame is sent to draw one page. Styles, components, tokens and schema go with the first
   load of a design version and are named after that; a frame that does not have them says so
   (`unshared`) and is sent them again. */
import type { LoadPayload, Shared, ToFrame } from '../../../frame/protocol.js';

/** One count for every frame, so a name never stands for two contents. */
let ids = 0;

const same = (a: Shared, b: Shared) =>
  a.css === b.css && a.tokens === b.tokens && a.schema === b.schema && a.components === b.components;

/** Compared by identity, and only where that differs by content; neither text is kept. */
const equal = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

type Drawn = Omit<LoadPayload, 'key'>;
const PLAIN = ['skin', 'css', 'screen', 'screenPath', 'state', 'run', 'pin', 'inspect', 'still'] as const;
const DEEP = ['tokens', 'schema', 'components', 'fixture', 'opens', 'conditions'] as const;

/** Whether two loads draw the same page, apart from the element open, which Run mode changes. */
export const sameDrawing = (a: Drawn, b: Drawn) =>
  PLAIN.every((k) => a[k] === b[k]) && DEEP.every((k) => equal(a[k], b[k]));

/** The loads of one frame element. */
export function sharing(post: (message: ToFrame) => void, capacity: 1 | 2 = 1) {
  const held: { id: number; content: Shared }[] = [];
  let last: LoadPayload | undefined;

  const load = (payload: LoadPayload) => {
    const { tokens, css, schema, components, ...page } = payload;
    const content: Shared = { tokens, css, schema, components };
    const known = held.find((entry) => same(entry.content, content));
    const id = known?.id ?? ++ids;
    if (!known) {
      held.push({ id, content });
      if (held.length > capacity) held.shift();
    }
    last = payload;
    post({ bd: 1, type: 'load', payload: page, shared: known ? { id } : { id, content } });
  };

  /** The frame's page is new, so it holds nothing. */
  const forget = () => {
    held.length = 0;
  };

  /** The frame lacked what the load with this key named. */
  const again = (key: number) => {
    if (last?.key !== key) return;
    forget();
    load(last);
  };

  return { load, forget, again };
}
