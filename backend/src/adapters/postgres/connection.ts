/* The PostgreSQL connection pool: its settings, startup check and the error codes it reports.
   The settings carry a user and password; nothing here prints them, only the host, port, database
   and schema, and only error codes (SQLSTATE or the socket's), never error messages. */
import pg from 'pg';

export interface PostgresSettings {
  host: string;
  port: number;
  database: string;
  user?: string;
  password?: string;
  /** TLS with the server certificate checked against Node's CA store (and NODE_EXTRA_CA_CERTS). */
  tls: boolean;
  /** The schema that holds this installation's tables; `public` by default. */
  schema: string;
}

/** Where the database is, for logs: never the user or password. */
export function describePostgres(settings: PostgresSettings): string {
  const host = settings.host.includes(':') ? `[${settings.host}]` : settings.host;
  const scheme = settings.tls ? 'postgres (TLS)' : 'postgres';
  return `${scheme} ${host}:${settings.port}/${settings.database}, schema "${settings.schema}"`;
}

// Counts and sizes are bigint; every value this application stores fits a JavaScript number.
const int8 = 20;
const types = {
  getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
    oid === int8
      ? (value: string) => Number(value)
      : pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser,
};

/** One pool of at most `max` connections; the schema is the search path of every connection. */
export function postgresPool(settings: PostgresSettings, max = 10): pg.Pool {
  return new pg.Pool({
    host: settings.host,
    port: settings.port,
    database: settings.database,
    ...(settings.user !== undefined && { user: settings.user }),
    ...(settings.password !== undefined && { password: settings.password }),
    ssl: settings.tls ? { rejectUnauthorized: true, servername: settings.host } : false,
    options: `-c search_path=${settings.schema}`,
    application_name: 'beetle-design',
    max,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    keepAlive: true,
    types,
  });
}

interface DriverError {
  code?: unknown;
  message?: unknown;
}

/** Errors the driver raises without a code, named by their fixed wording. */
const plainErrors: [RegExp, string][] = [
  [/does not support SSL/i, 'TLS_NOT_SUPPORTED'],
  [/timeout/i, 'CONNECTION_TIMEOUT'],
  [/password must be a string|SASL|SCRAM/i, 'AUTHENTICATION_FAILED'],
  [/Connection terminated/i, 'CONNECTION_TERMINATED'],
];

/** Common SQLSTATE codes, named so an operator can read the log line without a lookup. */
const sqlStates: Record<string, string> = {
  '28P01': 'invalid password',
  '28000': 'invalid authorization',
  '3D000': 'database does not exist',
  '3F000': 'schema does not exist',
  '42501': 'insufficient privilege',
  '53300': 'too many connections',
  '57P03': 'server is starting or shutting down',
};

/** A SQLSTATE, with its name when it is a common one. */
const sqlState = (code: unknown) =>
  typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)
    ? `SQLSTATE ${code}${sqlStates[code] ? ` (${sqlStates[code]})` : ''}`
    : undefined;

/** The socket's or TLS layer's code, such as ECONNREFUSED. */
const socketCode = (code: unknown) => (typeof code === 'string' && /^[A-Z0-9_]{2,40}$/.test(code) ? code : undefined);

const plainCode = (message: unknown) =>
  typeof message === 'string' ? plainErrors.find(([pattern]) => pattern.test(message))?.[1] : undefined;

/** A short code for a failure, never its message, which may quote the user or the query. */
export function postgresErrorCode(error: unknown): string {
  const { code, message } = (typeof error === 'object' && error !== null ? error : {}) as DriverError;
  return sqlState(code) ?? socketCode(code) ?? plainCode(message) ?? 'UnknownError';
}

/** A refusal (authentication, a missing database, no permission, an untrusted certificate, a
    server without TLS) will not change by waiting. */
const refused = (code: string) =>
  /^SQLSTATE (28|3D|3F|42501)/.test(code) ||
  /CERT|SELF_SIGNED|UNABLE_TO_VERIFY|HOSTNAME|TLS_NOT_SUPPORTED|AUTHENTICATION_FAILED/.test(code);

export interface PostgresCheck {
  attempts?: number;
  wait?: (ms: number) => Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const unreachable = (settings: PostgresSettings, code: string, attempt: number) =>
  new Error(
    `PostgreSQL (BEETLE_DESIGN_POSTGRES_URL): ${describePostgres(settings)} cannot be reached, ` +
      `${code} after ${attempt} ${attempt === 1 ? 'attempt' : 'attempts'}`,
  );

/** A pool whose first connection has answered. A refusal fails at once; anything else is tried
    again, at most `attempts` times, two seconds apart, before startup gives up. Idle connections
    that fail later are logged with their code and replaced by the pool on the next query. */
export async function connectPostgres(settings: PostgresSettings, check: PostgresCheck = {}): Promise<pg.Pool> {
  const attempts = check.attempts ?? 2;
  const wait = check.wait ?? sleep;
  for (let attempt = 1; ; attempt++) {
    const pool = postgresPool(settings);
    pool.on('error', (error) =>
      console.error(`PostgreSQL (BEETLE_DESIGN_POSTGRES_URL) connection lost: ${postgresErrorCode(error)}`),
    );
    try {
      await pool.query('SELECT 1');
      return pool;
    } catch (error) {
      await pool.end().catch(() => undefined);
      const code = postgresErrorCode(error);
      if (refused(code) || attempt >= attempts) throw unreachable(settings, code, attempt);
      await wait(2_000 * attempt);
    }
  }
}
