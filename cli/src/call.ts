/* One entry of the command table as one HTTP request. Body fields are options (`--message "…"`), or
   the whole body comes from `--data`: JSON, `@file`, or `-` for standard input. */
import { readFile } from 'node:fs/promises';
import { operations } from '@beetle-design/contracts';
import type { BodySchema, Command } from './commands.js';
import { wrong } from './failure.js';
import type { Request } from './http.js';

export type Options = Readonly<Record<string, string | boolean | undefined>>;

/** `ifMatch` as it is typed: `if-match`. */
export const flagOf = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const text = (options: Options, name: string): string | undefined => {
  const value = options[flagOf(name)];
  return typeof value === 'string' ? value : undefined;
};

async function stdin(): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of process.stdin) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

/** A local file's bytes, or standard input's for `-`. */
export async function bytesOf(file: string): Promise<Buffer> {
  if (file === '-') return stdin();
  return readFile(file).catch((error: NodeJS.ErrnoException) => {
    throw wrong(`${file} could not be read (${error.code}).`);
  });
}

const json = (value: string, from: string): unknown => {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw wrong(`${from} is not valid JSON.`);
  }
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `--data`: JSON, `@file` holding it, or `-` for standard input. */
export async function dataOf(given: string): Promise<Record<string, unknown>> {
  const file = given === '-' ? '-' : given.startsWith('@') ? given.slice(1) : undefined;
  const value = json(file === undefined ? given : (await bytesOf(file)).toString('utf8'), '--data');
  if (!isObject(value)) throw wrong('--data must be a JSON object.');
  return value;
}

/** A text field is taken as typed; any other is JSON, or `@file` holding it. */
async function fieldOf(schema: unknown, name: string, given: string): Promise<unknown> {
  const { type, enum: choices } = schema as { type?: string; enum?: unknown };
  if (type === 'string' || choices) return given;
  const value = given.startsWith('@') ? (await bytesOf(given.slice(1))).toString('utf8') : given;
  return json(value, `--${flagOf(name)}`);
}

async function bodyOf(schema: BodySchema, options: Options): Promise<Record<string, unknown>> {
  const data = text(options, 'data');
  const body = data === undefined ? {} : await dataOf(data);
  for (const [name, field] of Object.entries(schema.properties ?? {})) {
    const given = text(options, name);
    if (given !== undefined) body[name] = await fieldOf(field, name, given);
  }
  const missing = (schema.required ?? []).filter((name) => !(name in body)).map((name) => `--${flagOf(name)}`);
  if (missing.length) throw wrong(`This also needs ${missing.join(', ')}, or --data with the whole body.`);
  return body;
}

export const operationOf = (name: string) => {
  const found = operations.operations.find((op) => op.name === name);
  if (!found) throw new Error(`No operation ${name}`);
  return found;
};

function pathOf(command: Command, given: readonly string[], project: string | undefined): string {
  const { args = [], defaults = {}, words } = command;
  if (given.length > args.length) throw wrong(`${words} does not take "${given[args.length]}".`);
  const [path = ''] = operationOf(command.operation).path.split('?');
  return path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = name === 'project' ? project : (given[args.indexOf(name)] ?? defaults[name]);
    if (value === undefined)
      throw wrong(
        name === 'project' ? 'Name the project with --project, or run beetle-design init.' : `${words} needs ${name}.`,
      );
    return encodeURIComponent(value);
  });
}

/** `If-Match` as the API takes it: `"v3"`, from v3 or "v3". */
function versionHeader(options: Options): Record<string, string> {
  const tag = text(options, 'ifMatch');
  if (!tag) throw wrong('Give --if-match with the version that reading it printed.');
  if (!/^("v\d+"|v\d+)$/.test(tag)) throw wrong(`--if-match is a version such as v3, not "${tag}".`);
  return { 'if-match': tag.startsWith('"') ? tag : `"${tag}"` };
}

function queryOf({ query: names = [], defaults = {} }: Command, options: Options): string {
  const query = new URLSearchParams();
  for (const name of names) {
    const value = text(options, name) ?? defaults[name];
    if (value !== undefined) query.set(name, value);
  }
  return query.size ? `?${query}` : '';
}

/** What is sent with the request: a file's bytes, a JSON body, or nothing. */
async function contentOf(command: Command, options: Options): Promise<{ body?: BodyInit; type?: string }> {
  if (command.bytes) {
    const file = text(options, 'file');
    if (!file) throw wrong('Give the bytes with --file.');
    return { body: new Uint8Array(await bytesOf(file)), type: 'application/octet-stream' };
  }
  if (!command.body) return {};
  return { body: JSON.stringify(await bodyOf(command.body, options)), type: 'application/json' };
}

export async function requestOf(
  command: Command,
  { given, options, project }: { given: readonly string[]; options: Options; project: string | undefined },
): Promise<Request> {
  const path = `/api/v1${pathOf(command, given, project)}${queryOf(command, options)}`;
  const { method } = operationOf(command.operation);
  const version = command.ifMatch ? versionHeader(options) : {};
  const { body, type } = await contentOf(command, options);
  return { method, path, ...(body && { body }), headers: { ...version, ...(type && { 'content-type': type }) } };
}
