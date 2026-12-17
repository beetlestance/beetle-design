/* Redis settings. Setting BEETLE_DESIGN_REDIS_URL selects it; an empty value is unset, so Compose can
   pass every name through. A bad value stops startup with the setting's name; messages never
   repeat the URL, which may carry a password. */
import { createHash } from 'node:crypto';
import type { RedisSettings } from '../adapters/transient/redis-client.js';

const prefixPattern = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(:[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;
const databasePath = /^\/(\d{1,2})?$/;

const value = (env: NodeJS.ProcessEnv, key: string) => {
  const v = env[key]?.trim();
  return v ? v : undefined;
};

/** A host, an optional database number and nothing after it. */
const plainRedis = (url: URL) =>
  (url.protocol === 'redis:' || url.protocol === 'rediss:') &&
  url.hostname !== '' &&
  !url.search &&
  !url.hash &&
  databasePath.test(url.pathname || '/');

function readUrl(raw: string): URL {
  const url = URL.canParse(raw) ? new URL(raw) : undefined;
  if (!url || !plainRedis(url))
    throw new Error(
      'BEETLE_DESIGN_REDIS_URL must be a redis:// or rediss:// (TLS) URL: optional user and password, host, ' +
        'optional port and database number, no query',
    );
  return url;
}

function readPrefix(raw: string | undefined, origin: URL): string {
  // Two installations on one Redis differ by origin, so the default prefix does too.
  if (raw === undefined)
    return `beetle-design:${createHash('sha256').update(origin.origin, 'utf8').digest('hex').slice(0, 12)}`;
  if (raw.length > 100 || !prefixPattern.test(raw))
    throw new Error(
      'BEETLE_DESIGN_REDIS_PREFIX must be segments of letters, digits, ".", "_" and "-" joined by ":", ' +
        'at most 100 characters, with no leading or trailing ":"',
    );
  return raw;
}

/** The Redis settings, or undefined when BEETLE_DESIGN_REDIS_URL is unset (state stays in memory). */
export function readRedis(env: NodeJS.ProcessEnv, origin: URL): RedisSettings | undefined {
  const raw = value(env, 'BEETLE_DESIGN_REDIS_URL');
  if (!raw) {
    if (value(env, 'BEETLE_DESIGN_REDIS_PREFIX'))
      throw new Error('BEETLE_DESIGN_REDIS_URL is required when BEETLE_DESIGN_REDIS_PREFIX is set');
    return undefined;
  }
  return { url: readUrl(raw), prefix: readPrefix(value(env, 'BEETLE_DESIGN_REDIS_PREFIX'), origin) };
}

/** The config's `redis` field: present only when a URL is set. */
export function redisField(env: NodeJS.ProcessEnv, origin: URL): { redis?: RedisSettings } {
  const redis = readRedis(env, origin);
  return redis ? { redis } : {};
}
