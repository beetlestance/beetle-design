/* What a frame is sent to draw one page. Styles, components, tokens and schema go with the first
   load of a design version and are named after that; a frame that does not have them says so
   (`unshared`) and is sent them again. */
import type { LoadPayload, Shared, ToFrame } from '../../../frame/protocol.js';

/** One count for every frame, so a name never stands for two contents. */
let ids = 0;

const same = (a: Shared, b: Shared) =>
  a.css === b.css && a.tokens === b.tokens && a.schema === b.schema && a.components === b.components;

/** The loads of one frame element. */
export function sharing(post: (message: ToFrame) => void) {
  let held: { id: number; content: Shared } | undefined;
  let last: LoadPayload | undefined;

  const load = (payload: LoadPayload) => {
    const { tokens, css, schema, components, ...page } = payload;
    const content: Shared = { tokens, css, schema, components };
    const known = held && same(held.content, content) ? held : undefined;
    held = known ?? { id: (ids += 1), content };
    last = payload;
    const { id } = held;
    post({ bd: 1, type: 'load', payload: page, shared: known ? { id } : { id, content } });
  };

  /** The frame's page is new, so it holds nothing. */
  const forget = () => {
    held = undefined;
  };

  /** The frame lacked what the load with this key named. */
  const again = (key: number) => {
    if (last?.key !== key) return;
    forget();
    load(last);
  };

  return { load, forget, again };
}
