/* One project's live stream in one browser (docs/system/web.md#live-updates). One tab holds the
   connection, chosen by a Web Lock, and passes each message to the others, since a browser allows
   only six connections to a host over HTTP/1.1. Where there are no locks (plain HTTP away from this
   machine) every tab holds its own. */
import { liveBeatMs, liveChanges, type LiveChange } from '@beetle-design/contracts';

/** Longer without a word than this is not a stream: something in between holds or cut it. */
const SILENT_MS = liveBeatMs * 2 + 10_000;
/** A refused or failed connection that the browser will not retry is tried again after this long. */
const AGAIN_MS = 10_000;

export interface Listener {
  /** The stream is up (again): whatever changed before is not known. */
  up: () => void;
  /** Nothing is heard, so whoever listens has to ask by itself. */
  down: () => void;
  changed: (change: LiveChange) => void;
}

/** What the holder passes on; `who` is a tab that has just arrived asking whether there is one. */
type Passed = LiveChange | 'ready' | 'beat' | 'down' | 'who';

const isChange = (word: string): word is LiveChange => (liveChanges as readonly string[]).includes(word);

function passed(data: unknown): data is Passed {
  return (
    data === 'ready' ||
    data === 'beat' ||
    data === 'down' ||
    data === 'who' ||
    (typeof data === 'string' && isChange(data))
  );
}

/** Whether the stream is up, as far as this tab knows, and the silence that would end that. */
function hearing(listener: Listener, silent: () => void) {
  let live = false;
  let quiet: number | undefined;
  const down = () => {
    window.clearTimeout(quiet);
    if (live) listener.down();
    live = false;
  };
  return {
    live: () => live,
    down,
    hear(word: Passed) {
      if (word === 'who') return;
      if (word === 'down') return down();
      window.clearTimeout(quiet);
      quiet = window.setTimeout(() => {
        down();
        silent();
      }, SILENT_MS);
      const came = word === 'ready' || !live;
      live = true;
      if (came) listener.up();
      if (isChange(word)) listener.changed(word);
    },
  };
}

/** The connection itself, opened again where the browser gives up on it. */
function connection(url: string, heard: (word: Passed) => void) {
  let source: EventSource | undefined;
  let again: number | undefined;
  const close = () => {
    window.clearTimeout(again);
    source?.close();
    source = undefined;
  };
  const open = () => {
    close();
    const opened = new EventSource(url);
    source = opened;
    opened.onmessage = ({ data }) => {
      if (source === opened && passed(data)) heard(data);
    };
    opened.onerror = () => {
      if (source !== opened) return;
      heard('down');
      if (opened.readyState === EventSource.CLOSED) again = window.setTimeout(open, AGAIN_MS);
    };
  };
  return { open, close, reopen: () => source && open() };
}

/** Joins the project's stream; answers how to leave it. */
export function joinStream(project: string, listener: Listener): () => void {
  const name = `beetle-design:live:${project}`;
  const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(name);
  const left = new AbortController();
  let holding = false;
  const state = hearing(listener, () => own.reopen());
  const own = connection(`/api/v1/projects/${encodeURIComponent(project)}/events`, (word) => {
    state.hear(word);
    channel?.postMessage(word);
  });
  if (channel)
    channel.onmessage = ({ data }) => {
      if (!passed(data) || left.signal.aborted) return;
      const word = data;
      if (!holding) state.hear(word);
      else if (word === 'who' && state.live()) channel.postMessage('beat' satisfies Passed);
    };
  const hold = () => {
    if (left.signal.aborted) return Promise.resolve();
    holding = true;
    own.open();
    return new Promise<void>((release) => left.signal.addEventListener('abort', () => release()));
  };
  // Over plain HTTP on another name a browser has no locks.
  const locks = channel ? (navigator.locks as LockManager | undefined) : undefined;
  if (locks) {
    void locks.request(name, { signal: left.signal }, hold).catch(() => {
      if (!left.signal.aborted && !holding) void hold();
    });
    channel?.postMessage('who' satisfies Passed);
  } else void hold();

  const online = () => {
    if (holding && !state.live()) own.reopen();
  };
  window.addEventListener('online', online);
  return () => {
    window.removeEventListener('online', online);
    left.abort();
    own.close();
    state.down();
    channel?.close();
  };
}
