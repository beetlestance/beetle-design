/* PostgreSQL settings, error codes and log lines, without a server. The stores themselves run in
   postgres-integration.test.ts against a real one. */
import { describePostgres, postgresErrorCode } from '../src/adapters/postgres/connection.js';
import { readConfig } from '../src/bootstrap/config.js';
import { describeDatabase } from '../src/bootstrap/database.js';
import { readPostgres } from '../src/bootstrap/postgres-config.js';

const secret = 'pa:ss@w/rd-7f3a';
const url = `postgres://beetle:${encodeURIComponent(secret)}@db.example.com:6543/beetle_design`;
const read = (value: string, schema?: string) =>
  readPostgres({
    BEETLE_DESIGN_POSTGRES_URL: value,
    ...(schema === undefined ? {} : { BEETLE_DESIGN_POSTGRES_SCHEMA: schema }),
  });

describe('PostgreSQL settings', () => {
  it('is off unless the URL is set; an empty value is unset', () => {
    expect(readPostgres({})).toBeUndefined();
    expect(readPostgres({ BEETLE_DESIGN_POSTGRES_URL: ' ' })).toBeUndefined();
    expect(readConfig({}).postgres).toBeUndefined();
    expect(() => readPostgres({ BEETLE_DESIGN_POSTGRES_SCHEMA: 'design' })).toThrow(
      'BEETLE_DESIGN_POSTGRES_URL is required when BEETLE_DESIGN_POSTGRES_SCHEMA is set',
    );
  });

  it('reads host, port, database, decoded credentials and the schema', () => {
    expect(read(url, 'design_one')).toEqual({
      host: 'db.example.com',
      port: 6543,
      database: 'beetle_design',
      user: 'beetle',
      password: secret,
      tls: false,
      schema: 'design_one',
    });
    expect(read('postgresql://[::1]/design')).toEqual({
      host: '::1',
      port: 5432,
      database: 'design',
      tls: false,
      schema: 'public',
    });
  });

  it('takes TLS from sslmode; every TLS mode checks the certificate', () => {
    for (const mode of ['require', 'verify-ca', 'verify-full']) expect(read(`${url}?sslmode=${mode}`)?.tls).toBe(true);
    expect(read(`${url}?sslmode=disable`)?.tls).toBe(false);
  });

  it.each([
    ['another scheme', 'mysql://u:p@db.example.com/design'],
    ['no database', 'postgres://u:p@db.example.com'],
    ['no host', 'postgres:///design'],
    ['a weaker sslmode', `${url}?sslmode=prefer`],
    ['another query', `${url}?application_name=x`],
    ['sslmode twice', `${url}?sslmode=require&sslmode=disable`],
    ['a fragment', `${url}#x`],
    ['not a URL', 'host=db.example.com dbname=design'],
  ])('refuses %s and never repeats the URL', (_case, value) => {
    expect(() => read(value)).toThrow(/^BEETLE_DESIGN_POSTGRES_URL must be a postgres:\/\//);
    try {
      read(value);
    } catch (error) {
      expect((error as Error).message).not.toContain('db.example.com');
    }
  });

  it.each(['Design', 'pg_catalog', '1design', 'a-b', 'x'.repeat(64)])('refuses the schema %s', (schema) => {
    expect(() => read(url, schema)).toThrow(/^BEETLE_DESIGN_POSTGRES_SCHEMA must be a lowercase identifier/);
  });
});

describe('PostgreSQL diagnostics', () => {
  it('describes the database without the user or password', () => {
    const settings = read(`${url}?sslmode=verify-full`, 'design_one');
    if (!settings) throw new Error('no settings');
    const line = describePostgres(settings);
    expect(line).toBe('postgres (TLS) db.example.com:6543/beetle_design, schema "design_one"');
    expect(describeDatabase({ postgres: settings, databasePath: '/data/backend/design.sqlite' })).toBe(
      `Metadata is stored in PostgreSQL: ${line}.`,
    );
    expect(describeDatabase({ databasePath: '/data/backend/design.sqlite' })).toBe(
      'Metadata is stored in SQLite at /data/backend/design.sqlite.',
    );
  });

  it.each([
    [
      { code: '28P01', message: 'password authentication failed for user "beetle"' },
      'SQLSTATE 28P01 (invalid password)',
    ],
    [{ code: '42P01', message: 'relation "x" does not exist' }, 'SQLSTATE 42P01'],
    [{ code: 'ECONNREFUSED', message: `connect ECONNREFUSED ${secret}` }, 'ECONNREFUSED'],
    [{ code: 'SELF_SIGNED_CERT_IN_CHAIN' }, 'SELF_SIGNED_CERT_IN_CHAIN'],
    [new Error('The server does not support SSL connections'), 'TLS_NOT_SUPPORTED'],
    [new Error('Connection terminated due to connection timeout'), 'CONNECTION_TIMEOUT'],
    [new Error('SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string'), 'AUTHENTICATION_FAILED'],
    [new Error(`something about ${secret}`), 'UnknownError'],
    ['a string', 'UnknownError'],
  ])('names %o by its code only', (error, code) => {
    expect(postgresErrorCode(error)).toBe(code);
  });
});
