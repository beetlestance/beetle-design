/* An in-process stand-in for Redis that runs the transient state's four scripts, with key expiry
   on the wall clock. `down` makes every command fail the way a lost connection does. */
import { countScript, dropScript, holdScript, takeScript } from '../src/adapters/transient/redis-state.js';
import type { RedisConnection } from '../src/adapters/transient/redis-client.js';

interface Entry {
  value: number | Map<string, string>;
  expiresAt?: number;
}

export interface RedisDouble extends RedisConnection {
  down: boolean;
  closed: boolean;
  keys(): string[];
  ttl(key: string): number | undefined;
}

/** What the client raises for a command sent while it is disconnected. */
export class ClientOfflineError extends Error {}

export function redisDouble(): RedisDouble {
  const data = new Map<string, Entry>();
  const live = (key: string) => {
    const entry = data.get(key);
    if (entry?.expiresAt !== undefined && entry.expiresAt <= Date.now()) data.delete(key);
    return data.get(key);
  };
  const scripts: Record<string, (keys: string[], args: string[]) => unknown> = {
    [holdScript]: ([key, replaces], [digest, login, ttl]) => {
      if (replaces) data.delete(replaces);
      const fields = new Map([
        ['digest', digest as string],
        ['login', login as string],
      ]);
      data.set(key as string, { value: fields, expiresAt: Date.now() + Number(ttl) });
      return 1;
    },
    [takeScript]: ([key], [digest]) => {
      const fields = live(key as string)?.value;
      if (!(fields instanceof Map) || fields.get('digest') !== digest) return null;
      data.delete(key as string);
      return fields.get('login') ?? null;
    },
    [countScript]: ([key], [windowMs]) => {
      const entry = live(key as string) ?? { value: 0 };
      const count = (entry.value as number) + 1;
      data.set(key as string, { value: count, expiresAt: entry.expiresAt ?? Date.now() + Number(windowMs) });
      return count;
    },
    [dropScript]: ([key]) => (data.delete(key as string), 1),
  };
  const double: RedisDouble = {
    down: false,
    closed: false,
    async eval(script, { keys, arguments: args }) {
      if (double.down) throw new ClientOfflineError('The client is offline');
      const run = scripts[script];
      if (!run) throw new Error('unknown script');
      return run(keys, args);
    },
    async close() {
      double.closed = true;
    },
    keys: () => [...data.keys()].filter((key) => live(key)),
    ttl: (key) => {
      const at = live(key)?.expiresAt;
      return at === undefined ? undefined : at - Date.now();
    },
  };
  return double;
}
