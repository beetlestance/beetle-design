/* PostgreSQL settings. Setting BEETLE_DESIGN_POSTGRES_URL selects it; an empty value is unset, so
   Compose can pass every name through. A bad value stops startup with the setting's name; messages
   never repeat the URL, which carries a password. */
import type { PostgresSettings } from '../adapters/postgres/connection.js';

// An unquoted identifier that is not one of PostgreSQL's own (pg_*).
const schemaName = /^(?!pg_)[a-z_][a-z0-9_]{0,62}$/;
const databaseName = /^\/[A-Za-z0-9_.-]{1,63}$/;
const tlsModes = new Set(['require', 'verify-ca', 'verify-full']);

const value = (env: NodeJS.ProcessEnv, key: string) => {
  const v = env[key]?.trim();
  return v ? v : undefined;
};

const urlRule =
  'BEETLE_DESIGN_POSTGRES_URL must be a postgres:// or postgresql:// URL: optional user and password, host, ' +
  'optional port, a database name, and at most the query sslmode=disable, require, verify-ca or verify-full';

/** Only `sslmode`; any TLS mode checks the server certificate and host name. */
function readTls(url: URL): boolean {
  const keys = [...url.searchParams.keys()];
  if (keys.some((key) => key !== 'sslmode') || keys.length > 1) throw new Error(urlRule);
  const mode = url.searchParams.get('sslmode') ?? 'disable';
  if (mode !== 'disable' && !tlsModes.has(mode)) throw new Error(urlRule);
  return mode !== 'disable';
}

function readPort(url: URL): number {
  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(urlRule);
  return port;
}

const decoded = (part: string) => {
  try {
    return part ? decodeURIComponent(part) : undefined;
  } catch {
    throw new Error(urlRule);
  }
};

/** A postgres:// URL with a host and a database name and no fragment. */
function parse(raw: string): URL {
  const url = URL.canParse(raw) ? new URL(raw) : undefined;
  const scheme = url?.protocol === 'postgres:' || url?.protocol === 'postgresql:';
  if (!url || !scheme || !url.hostname || url.hash || !databaseName.test(url.pathname)) throw new Error(urlRule);
  return url;
}

function readUrl(raw: string): Omit<PostgresSettings, 'schema'> {
  const url = parse(raw);
  const user = decoded(url.username);
  const password = decoded(url.password);
  return {
    host: url.hostname.replace(/^\[(.*)\]$/, '$1'),
    port: readPort(url),
    database: url.pathname.slice(1),
    ...(user !== undefined && { user }),
    ...(password !== undefined && { password }),
    tls: readTls(url),
  };
}

function readSchema(raw: string | undefined): string {
  if (raw === undefined) return 'public';
  if (!schemaName.test(raw))
    throw new Error(
      'BEETLE_DESIGN_POSTGRES_SCHEMA must be a lowercase identifier: letters, digits and "_", ' +
        'at most 63 characters, starting with a letter or "_", not pg_',
    );
  return raw;
}

/** The PostgreSQL settings, or undefined when BEETLE_DESIGN_POSTGRES_URL is unset (SQLite on the volume). */
export function readPostgres(env: NodeJS.ProcessEnv): PostgresSettings | undefined {
  const raw = value(env, 'BEETLE_DESIGN_POSTGRES_URL');
  if (!raw) {
    if (value(env, 'BEETLE_DESIGN_POSTGRES_SCHEMA'))
      throw new Error('BEETLE_DESIGN_POSTGRES_URL is required when BEETLE_DESIGN_POSTGRES_SCHEMA is set');
    return undefined;
  }
  return { ...readUrl(raw), schema: readSchema(value(env, 'BEETLE_DESIGN_POSTGRES_SCHEMA')) };
}

/** The config's `postgres` field: present only when a URL is set. */
export function postgresField(env: NodeJS.ProcessEnv): { postgres?: PostgresSettings } {
  const postgres = readPostgres(env);
  return postgres ? { postgres } : {};
}
