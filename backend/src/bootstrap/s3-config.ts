/* S3-compatible storage settings. Setting BEETLE_DESIGN_S3_BUCKET selects it; an empty value is
   unset, so Compose can pass every name through. A bad value stops startup with the setting's
   name; messages never repeat an endpoint or credential value. */
import type { S3Settings } from '../adapters/blobs/s3-client.js';

const names = ['REGION', 'ENDPOINT', 'PREFIX', 'FORCE_PATH_STYLE'].map((n) => `BEETLE_DESIGN_S3_${n}`);
// Lowercase DNS-style bucket names, as S3 and S3-compatible providers accept them.
const bucketName = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const regionName = /^[a-z0-9-]{1,32}$/;
const prefixPath = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;

const value = (env: NodeJS.ProcessEnv, key: string) => {
  const v = env[key]?.trim();
  return v ? v : undefined;
};

/** An origin and nothing else: no user, password, path, query or fragment. */
const bare = (url: URL) => !url.username && !url.password && !url.search && !url.hash && url.pathname === '/';

function readEndpoint(raw: string | undefined): URL | undefined {
  if (raw === undefined) return undefined;
  const url = URL.canParse(raw) ? new URL(raw) : undefined;
  if (!url || !bare(url) || (url.protocol !== 'https:' && url.protocol !== 'http:'))
    throw new Error(
      'BEETLE_DESIGN_S3_ENDPOINT must be an https:// (or http:// on a trusted network) origin, without credentials, path or query',
    );
  return url;
}

function readPrefix(raw: string | undefined): string {
  if (raw === undefined) return '';
  if (raw.length > 200 || !prefixPath.test(raw))
    throw new Error(
      'BEETLE_DESIGN_S3_PREFIX must be key segments of letters, digits, ".", "_" and "-" joined by "/", at most 200 characters, with no leading or trailing "/"',
    );
  return raw;
}

function readPathStyle(raw: string | undefined): boolean {
  if (raw === undefined || raw === 'false') return false;
  if (raw === 'true') return true;
  throw new Error(`BEETLE_DESIGN_S3_FORCE_PATH_STYLE must be true or false, got "${raw}"`);
}

/** Static credentials come in pairs; one without the other would silently fall through the chain. */
function checkCredentialPair(env: NodeJS.ProcessEnv): void {
  const id = value(env, 'AWS_ACCESS_KEY_ID');
  const secret = value(env, 'AWS_SECRET_ACCESS_KEY');
  if (id && !secret) throw new Error('AWS_SECRET_ACCESS_KEY is required when AWS_ACCESS_KEY_ID is set');
  if (secret && !id) throw new Error('AWS_ACCESS_KEY_ID is required when AWS_SECRET_ACCESS_KEY is set');
}

/** The S3 settings, or undefined when BEETLE_DESIGN_S3_BUCKET is unset (blobs stay on the data volume). */
export function readS3(env: NodeJS.ProcessEnv): S3Settings | undefined {
  const bucket = value(env, 'BEETLE_DESIGN_S3_BUCKET');
  if (!bucket) {
    const set = names.filter((name) => value(env, name));
    if (set.length) throw new Error(`BEETLE_DESIGN_S3_BUCKET is required when ${set.join(', ')} is set`);
    return undefined;
  }
  if (!bucketName.test(bucket))
    throw new Error('BEETLE_DESIGN_S3_BUCKET must be 3 to 63 lowercase letters, digits, "." and "-"');
  const region = value(env, 'BEETLE_DESIGN_S3_REGION');
  if (!region) throw new Error('BEETLE_DESIGN_S3_REGION is required when BEETLE_DESIGN_S3_BUCKET is set');
  if (!regionName.test(region))
    throw new Error('BEETLE_DESIGN_S3_REGION must be a region name such as eu-west-1 (lowercase letters, digits, "-")');
  checkCredentialPair(env);
  const endpoint = readEndpoint(value(env, 'BEETLE_DESIGN_S3_ENDPOINT'));
  return {
    bucket,
    region,
    ...(endpoint && { endpoint }),
    prefix: readPrefix(value(env, 'BEETLE_DESIGN_S3_PREFIX')),
    forcePathStyle: readPathStyle(value(env, 'BEETLE_DESIGN_S3_FORCE_PATH_STYLE')),
  };
}

/** The config's `s3` field: present only when a bucket is set. */
export function s3Field(env: NodeJS.ProcessEnv): { s3?: S3Settings } {
  const s3 = readS3(env);
  return s3 ? { s3 } : {};
}
