/* The Redis connection: its settings, startup check, reconnection and the error codes it reports.
   The URL may carry a user and password; nothing here prints the URL, only its host, port and
   database, and only error codes, never error messages. */
import { createClient } from '@redis/client';

export interface RedisSettings {
  /** `redis://` or `rediss://` (TLS), with optional user, password and database number. */
  url: URL;
  /** The key namespace for this installation, without a trailing `:`. */
  prefix: string;
}

/** The commands the transient state sends; tests pass a double. */
export interface RedisConnection {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
  close(): Promise<void>;
}

/** Where Redis is, for logs: scheme, host, port and database; never the user or password. */
export function describeRedis(settings: Pick<RedisSettings, 'url'>): string {
  const { protocol, hostname, port, pathname } = settings.url;
  const database = pathname.length > 1 ? pathname : '/0';
  return `${protocol}//${hostname}:${port || '6379'}${database}`;
}

interface ClientError {
  code?: unknown;
  message?: unknown;
  constructor?: { name?: unknown };
}

/** The socket's or TLS layer's code, such as ECONNREFUSED. */
const socketCode = ({ code }: ClientError) =>
  typeof code === 'string' && /^[A-Z0-9_]{2,40}$/.test(code) ? code : undefined;

/** A Redis error reply starts with its code, such as WRONGPASS; the rest is not read. */
const replyCode = ({ message }: ClientError) =>
  typeof message === 'string' ? /^([A-Z][A-Z_]{2,30})(\s|$)/.exec(message)?.[1] : undefined;

/** The client's own error class, such as ConnectionTimeoutError. */
const className = ({ constructor }: ClientError) => {
  const name = constructor?.name;
  return typeof name === 'string' && /^\w{1,40}Error$/.test(name) && name !== 'Error' ? name : undefined;
};

/** A short code for a failure, never its message, which may quote the connection. */
export function redisErrorCode(error: unknown): string {
  const e = (typeof error === 'object' && error !== null ? error : {}) as ClientError;
  return socketCode(e) ?? replyCode(e) ?? className(e) ?? 'UnknownError';
}

/** A refusal (wrong password, no permission, a certificate that is not trusted) will not change
    by waiting. */
const refused = (code: string) =>
  ['WRONGPASS', 'NOAUTH', 'NOPERM'].includes(code) || /CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code);

export interface RedisCheck {
  attempts?: number;
  wait?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const unreachable = (settings: RedisSettings, code: string, attempt: number) =>
  new Error(
    `Redis (BEETLE_DESIGN_REDIS_URL): ${describeRedis(settings)} cannot be reached, ` +
      `${code} after ${attempt} ${attempt === 1 ? 'attempt' : 'attempts'}`,
  );

/** One client. Before startup succeeds a lost connection is not retried, so a failure reaches the
    startup check; after it the client reconnects with backoff, and commands sent while it is
    disconnected fail at once instead of waiting. Each state change is logged once. */
function client(settings: RedisSettings, log: (line: string) => void) {
  let started = false;
  let down = false;
  const redis = createClient({
    url: settings.url.href,
    disableOfflineQueue: true,
    // A command without an answer in 2 s fails, even once sent: a request never waits on Redis
    // longer than that. The server may still run it; every script tolerates that.
    commandOptions: { timeout: 2_000, rejectInFlight: true },
    socket: {
      connectTimeout: 5_000,
      reconnectStrategy: (retries: number) => (started ? Math.min(250 * (retries + 1), 5_000) : false),
    },
  });
  redis.on('error', (error: unknown) => {
    if (!started || down) return;
    down = true;
    log(`Redis (BEETLE_DESIGN_REDIS_URL) is not answering: ${redisErrorCode(error)}; reconnecting.`);
  });
  redis.on('ready', () => {
    if (!down) return;
    down = false;
    log('Redis (BEETLE_DESIGN_REDIS_URL) answers again.');
  });
  return { redis, start: () => (started = true) };
}

/** A connected client that has answered PING. A refusal fails at once; anything else is tried
    again, at most `attempts` times, two seconds apart, before startup gives up. */
export async function connectRedis(settings: RedisSettings, check: RedisCheck = {}): Promise<RedisConnection> {
  const attempts = check.attempts ?? 2;
  const wait = check.wait ?? sleep;
  const log = check.log ?? ((line: string) => console.error(line));
  for (let attempt = 1; ; attempt++) {
    const { redis, start } = client(settings, log);
    try {
      await redis.connect();
      await redis.ping();
      start();
      return redis;
    } catch (error) {
      if (redis.isOpen) redis.destroy();
      const code = redisErrorCode(error);
      if (refused(code) || attempt >= attempts) throw unreachable(settings, code, attempt);
      await wait(2_000 * attempt);
    }
  }
}
