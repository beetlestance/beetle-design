/* Whether a project's changes are being told to this tab (docs/system/web.md#live-updates). While
   they are, what is told is read again by the queries that read it anyway, and their timers rest. */
import { useCallback, useSyncExternalStore } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { LiveChange } from '@beetle-design/contracts';
import { joinStream } from './stream.js';

/** A hidden tab lets go of its stream after this long. */
const HIDDEN_MS = 30_000;
/** A screen that replaces another finds the stream still there. */
const LINGER_MS = 1_000;

/** What each change can alter, by the first part of the query's key. */
const reads: Record<LiveChange, readonly string[]> = {
  design: ['design', 'design-review', 'directions'],
  review: ['design-review'],
  comparisons: ['design-review'],
  directions: ['directions'],
};

async function readAgain(client: QueryClient, project: string, names: readonly string[]) {
  await Promise.all(
    names.map(async (name) => {
      const queryKey = [name, project];
      // A first read still on its way cannot be cancelled and may be older than the change.
      const first = client.isFetching({ queryKey, predicate: (query) => query.state.data === undefined });
      await client.invalidateQueries({ queryKey });
      if (first) await client.invalidateQueries({ queryKey });
    }),
  );
}

interface Watch {
  up: boolean;
  watchers: Set<() => void>;
  end: () => void;
  ending?: number | undefined;
}

const watches = new Map<string, Watch>();

/** Joins while the tab is seen, and for a while after. */
function follow(client: QueryClient, project: string, up: (is: boolean) => void): () => void {
  let leave: (() => void) | undefined;
  let hidden: number | undefined;
  const join = () => {
    leave ??= joinStream(project, {
      up: () => {
        up(true);
        void readAgain(client, project, reads.design);
      },
      down: () => up(false),
      changed: (change) => void readAgain(client, project, reads[change]),
    });
  };
  const quit = () => {
    leave?.();
    leave = undefined;
  };
  const seen = () => {
    window.clearTimeout(hidden);
    if (document.visibilityState === 'visible') join();
    else hidden = window.setTimeout(quit, HIDDEN_MS);
  };
  document.addEventListener('visibilitychange', seen);
  join();
  seen();
  return () => {
    document.removeEventListener('visibilitychange', seen);
    window.clearTimeout(hidden);
    quit();
  };
}

function watch(client: QueryClient, project: string, changed: () => void): () => void {
  let held = watches.get(project);
  if (!held) {
    const made: Watch = { up: false, watchers: new Set(), end: () => undefined };
    watches.set(project, made);
    made.end = follow(client, project, (is) => {
      made.up = is;
      for (const tell of made.watchers) tell();
    });
    held = made;
  }
  const one = held;
  window.clearTimeout(one.ending);
  one.watchers.add(changed);
  return () => {
    one.watchers.delete(changed);
    if (one.watchers.size > 0) return;
    one.ending = window.setTimeout(() => {
      watches.delete(project);
      one.end();
    }, LINGER_MS);
  };
}

const streams = () => typeof EventSource !== 'undefined';

/** `wanted`: whether this reader would otherwise ask on a timer. */
export function useLive(project: string, wanted = true): boolean {
  const client = useQueryClient();
  const listens = wanted && streams();
  const subscribe = useCallback(
    (changed: () => void) => (listens ? watch(client, project, changed) : () => undefined),
    [client, project, listens],
  );
  return useSyncExternalStore(subscribe, () => listens && (watches.get(project)?.up ?? false));
}
