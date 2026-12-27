import type { BlockList } from 'node:net';
import { join } from 'node:path';
import type { OidcSettings } from '../adapters/http/session/oidc-client.js';
import type { S3Settings } from '../adapters/blobs/s3-client.js';
import type { RedisSettings } from '../adapters/transient/redis-client.js';
import type { PostgresSettings } from '../adapters/postgres/connection.js';
import { postgresField } from './postgres-config.js';
import { proxyField } from './proxy-config.js';
import { redisField } from './redis-config.js';
import { s3Field } from './s3-config.js';

export interface Config {
  dataDir: string;
  databasePath: string;
  listenHost: string;
  listenPort: number;
  origin: URL;
  /** Where agents and other programs call (decision 028); the origin unless set. */
  mcpOrigin: URL;
  /** Network access requires an HTTPS origin and an OIDC provider. */
  access: 'local' | 'network';
  oidc?: OidcSettings;
  /** Proxies whose `X-Forwarded-For` is believed, when `BEETLE_DESIGN_TRUSTED_PROXIES` is set. */
  trustedProxies?: BlockList;
  /** Whether startup installs the sample project; `BEETLE_DESIGN_SAMPLE` on (default) or off. */
  sample: boolean;
  /** Where the image keeps the sample bundle. */
  sampleDir: string;
  /** Where the image keeps the sample design; `BEETLE_DESIGN_SAMPLE_DESIGN_DIR`, default /app/sample-design. */
  sampleDesignDir: string;
  /** A handoff's preview.html as the web build made it; `BEETLE_DESIGN_PREVIEW_FILE`, default beside the program. */
  previewFile: string;
  /** The beetle-design command it serves; `BEETLE_DESIGN_CLI_FILE`, default beside the program. */
  cliFile: string;
  /** Days an unused stored file is kept before the sweep deletes it; `BEETLE_DESIGN_BLOB_RETENTION_DAYS`, default 7. */
  blobRetentionDays: number;
  /** Days the audit list is kept; `BEETLE_DESIGN_AUDIT_DAYS`, 30 to 730, default 180. */
  auditDays: number;
  /** S3-compatible storage for committed blobs, when `BEETLE_DESIGN_S3_BUCKET` is set. */
  s3?: S3Settings;
  /** Redis for pending sign-ins and rate limits, when `BEETLE_DESIGN_REDIS_URL` is set. */
  redis?: RedisSettings;
  /** PostgreSQL for durable metadata, when `BEETLE_DESIGN_POSTGRES_URL` is set; else SQLite. */
  postgres?: PostgresSettings;
}

const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Network access must be chosen, never a side effect of one address (decision 015). */
function accessFor(env: NodeJS.ProcessEnv, origin: URL): 'local' | 'network' {
  const access = env.BEETLE_DESIGN_ACCESS ?? 'local';
  if (access !== 'local' && access !== 'network')
    throw new Error(`BEETLE_DESIGN_ACCESS must be local or network, got "${access}"`);
  const bind = env.BEETLE_DESIGN_BIND ?? '127.0.0.1';
  if (access === 'local' && (!loopback.has(origin.hostname) || !loopback.has(bind)))
    throw new Error(
      'network_access_required: BEETLE_DESIGN_ORIGIN or BEETLE_DESIGN_BIND is not loopback; set BEETLE_DESIGN_ACCESS=network',
    );
  if (access === 'network' && origin.protocol !== 'https:')
    throw new Error('BEETLE_DESIGN_ACCESS=network needs an https:// BEETLE_DESIGN_ORIGIN');
  return access;
}

function readBackchannelOrigin(value: string | undefined): URL | undefined {
  if (!value) return undefined;
  if (!/^https?:\/\/[^\s\\/@?#]+\/?$/i.test(value) || !URL.canParse(value))
    throw new Error('BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN must be an HTTP or HTTPS origin');
  return new URL(value);
}

/** The address programs use; the origin people open unless another is set. */
function readMcpOrigin(value: string | undefined, origin: URL, access: Config['access']): URL {
  if (!value) return origin;
  const name = 'BEETLE_DESIGN_MCP_ORIGIN';
  if (!/^https?:\/\/[^\s\\/@?#]+\/?$/i.test(value) || !URL.canParse(value))
    throw new Error(`${name} must be an HTTP or HTTPS origin: scheme, host and port only`);
  const found = new URL(value);
  if (found.origin === origin.origin) throw new Error(`${name} must differ from BEETLE_DESIGN_ORIGIN, or be unset`);
  if (access === 'local' && !loopback.has(found.hostname))
    throw new Error(`${name} must be a loopback address on a local installation`);
  return found;
}

function readApiAudience(value: string | undefined): string | undefined {
  const audience = value?.trim();
  if (audience && audience.length > 512)
    throw new Error('BEETLE_DESIGN_OIDC_API_AUDIENCE must be at most 512 characters');
  return audience || undefined;
}

/** What the sign-in page calls the provider; its host unless set. */
function readProviderName(value: string | undefined): string | undefined {
  const name = value?.trim();
  if (name && name.length > 40) throw new Error('BEETLE_DESIGN_OIDC_NAME must be 1 to 40 characters');
  return name || undefined;
}

function readOidc(env: NodeJS.ProcessEnv): OidcSettings {
  const required = (key: string): string => {
    const value = env[key];
    if (!value || !value.trim()) throw new Error(`${key} is required for network access`);
    return value;
  };
  const issuer = new URL(required('BEETLE_DESIGN_OIDC_ISSUER'));
  if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.search || issuer.hash)
    throw new Error('BEETLE_DESIGN_OIDC_ISSUER must be an HTTPS issuer URL');
  const ownerEmail = required('BEETLE_DESIGN_OIDC_OWNER_EMAIL');
  if (!/^[^\s@]+@[^\s@]+$/.test(ownerEmail)) throw new Error('BEETLE_DESIGN_OIDC_OWNER_EMAIL must be an email address');
  const backchannelOrigin = readBackchannelOrigin(env.BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN);
  const apiAudience = readApiAudience(env.BEETLE_DESIGN_OIDC_API_AUDIENCE);
  const name = readProviderName(env.BEETLE_DESIGN_OIDC_NAME);
  return {
    issuer,
    ...(backchannelOrigin && { backchannelOrigin }),
    ...(apiAudience && { apiAudience }),
    ...(name && { name }),
    clientId: required('BEETLE_DESIGN_OIDC_CLIENT_ID'),
    clientSecret: required('BEETLE_DESIGN_OIDC_CLIENT_SECRET'),
    ownerEmail,
  };
}

function sampleOn(env: NodeJS.ProcessEnv): boolean {
  const value = env.BEETLE_DESIGN_SAMPLE ?? 'on';
  if (value !== 'on' && value !== 'off') throw new Error(`BEETLE_DESIGN_SAMPLE must be on or off, got "${value}"`);
  return value === 'on';
}

/** Whether the samples install, and where the image keeps them. */
const samples = (env: NodeJS.ProcessEnv) => ({
  sample: sampleOn(env),
  sampleDir: env.BEETLE_DESIGN_SAMPLE_DIR ?? '/app/sample',
  sampleDesignDir: env.BEETLE_DESIGN_SAMPLE_DESIGN_DIR ?? '/app/sample-design',
});

function retentionDays(env: NodeJS.ProcessEnv): number {
  const raw = env.BEETLE_DESIGN_BLOB_RETENTION_DAYS?.trim() || '7';
  const days = /^\d{1,5}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(days) || days < 1)
    throw new Error(`BEETLE_DESIGN_BLOB_RETENTION_DAYS must be a whole number of days, 1 or more, got "${raw}"`);
  return days;
}

function auditDays(env: NodeJS.ProcessEnv): number {
  const raw = env.BEETLE_DESIGN_AUDIT_DAYS?.trim() || '180';
  const days = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(days) || days < 30 || days > 730)
    throw new Error(`BEETLE_DESIGN_AUDIT_DAYS must be a whole number of days from 30 to 730, got "${raw}"`);
  return days;
}

function port(value: string, name: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`${name} must be a port number, got "${value}"`);
  return n;
}

/** What the build puts beside the program. */
const madeFiles = (env: NodeJS.ProcessEnv) => ({
  cliFile: env.BEETLE_DESIGN_CLI_FILE ?? join(import.meta.dirname, 'cli.mjs'),
  previewFile: env.BEETLE_DESIGN_PREVIEW_FILE ?? join(import.meta.dirname, 'preview.html'),
});

/** Reads the environment once at start; any invalid value stops the process with its name. */
export function readConfig(env: NodeJS.ProcessEnv): Config {
  const dataDir = env.BEETLE_DESIGN_DATA ?? '/data';
  const origin = new URL(env.BEETLE_DESIGN_ORIGIN ?? 'http://127.0.0.1:4570');
  if (origin.pathname !== '/' || origin.search || origin.hash)
    throw new Error('BEETLE_DESIGN_ORIGIN must be scheme, host and port only');
  const access = accessFor(env, origin);
  const storage = s3Field(env);
  const transient = redisField(env, origin);
  const database = postgresField(env);
  return {
    dataDir,
    databasePath: join(dataDir, 'backend', 'design.sqlite'),
    listenHost: env.BEETLE_DESIGN_LISTEN_HOST ?? '0.0.0.0',
    listenPort: port(env.BEETLE_DESIGN_LISTEN_PORT ?? '4571', 'BEETLE_DESIGN_LISTEN_PORT'),
    origin,
    mcpOrigin: readMcpOrigin(env.BEETLE_DESIGN_MCP_ORIGIN, origin, access),
    access,
    ...(access === 'network' && { oidc: readOidc(env) }),
    ...proxyField(env),
    ...samples(env),
    ...madeFiles(env),
    blobRetentionDays: retentionDays(env),
    auditDays: auditDays(env),
    ...storage,
    ...transient,
    ...database,
  };
}

/** readConfig for the entry points: a bad value prints one line naming it and exits 2. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  try {
    return readConfig(env);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(2);
  }
}
