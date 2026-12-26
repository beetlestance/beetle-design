/* One shared copy of the current schema and component sources. Expansion and
   binding use the same rules as the frame and never need a layout engine. */
import { openTargets } from '../../../frame/address.js';
import { unstamp } from '../../../frame/expand.js';
import { reasonOf } from '../../../frame/render.js';
import type { LoadPayload } from '../../../frame/protocol.js';
import { reader } from './structure-tree.js';
import { sorted } from './styles.js';

export type Library = Pick<LoadPayload, 'components' | 'schema'>;
export interface Request {
  shared?: Library;
  page: Pick<LoadPayload, 'screen' | 'screenPath' | 'fixture' | 'state'>;
  css?: string;
}
export interface Report {
  cleanText: boolean;
  targets: ReadonlySet<string>;
  reason: string | null;
}
export interface Answer {
  page: Report | null;
  rules?: ReturnType<typeof sorted>;
}
let library: Library | undefined;
function inspect({ page, shared }: Request): Report | null {
  if (shared) library = shared;
  if (!library) return null;
  const { parse, component, budget } = reader();
  const root = parse(page.screen);
  unstamp(root);
  const payload = {
    ...page,
    ...library,
    key: 0,
    open: null,
    run: false,
    opens: [],
    skin: '',
    tokens: { all: {}, skins: {} },
    css: '',
  };
  const reason = reasonOf(payload, root, component);
  if (reason?.startsWith('the runtime failed')) return null;
  return {
    reason,
    cleanText: reason === null && !budget.candidate,
    targets: reason ? new Set() : openTargets(root, page.screenPath),
  };
}
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const answer: Answer = { page: null };
  try {
    answer.page = inspect(data);
    if (data.css) answer.rules = sorted(data.css);
  } catch {
    /* Let the browser handle an unsupported operation. */
  }
  self.postMessage(answer);
};
