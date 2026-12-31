/* The one browser: started when a page of it is first needed, closed when nothing has used it for a
   while, and never shared by two projects. */
import { BrowserFailed, type Browser } from './chrome.js';
import { count, spent, timed } from './meter.js';
import { turns, type Want } from './turns.js';

const IDLE_MS = 10_000;

export function pages(launch: () => Promise<Browser>) {
  let active: { scope: string; browser: Browser } | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let closing = Promise.resolve();
  let retire = false;

  // The next browser waits for this, so that two never share the memory limit.
  function close() {
    clearTimeout(idle);
    if (active) closing = active.browser.close();
    active = undefined;
    return closing;
  }

  const line = turns({
    ready: (scope) => active?.scope === scope,
    // Never tear down a browser while another of its pages is in use.
    halted: () => retire,
    taken: () => clearTimeout(idle),
    emptied() {
      if (!retire) {
        idle = setTimeout(close, IDLE_MS);
        return;
      }
      retire = false;
      void close();
    },
  });

  async function browserFor(scope: string) {
    if (active?.scope !== scope) {
      await timed('browser', close);
      const browser = await timed('browser', launch);
      count('browsers');
      active = { scope, browser };
      line.advance();
    }
    return active.browser;
  }

  async function turn<T>(scope: string, want: Want, task: (page: number) => Promise<T>): Promise<T> {
    const asked = performance.now();
    const page = await line.take(scope, want);
    spent('waiting', performance.now() - asked);
    try {
      return await task(page);
    } finally {
      line.give(page);
    }
  }

  // What failed or was stopped may still be executing. Destroy its context
  // before releasing the page, leaving the others undisturbed.
  async function recover(error: unknown, scope: string, page: number) {
    const instance = active?.scope === scope ? active.browser : undefined;
    if (!(error instanceof BrowserFailed) && instance) {
      try {
        await timed('discard', () => instance.discard(page));
        count('pagesDiscarded');
        return;
      } catch {
        count('discardFailures');
      }
    }
    retire = true;
  }

  return { turn, browserFor, recover, atWork: line.atWork };
}
