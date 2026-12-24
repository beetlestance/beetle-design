/* One tool call as one request of the public API, made in process through the same router with the
   caller's Authorization header, so the route's permissions, validation, refusals and audit apply
   unchanged. Nothing here reads a store. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { client } from '../session/accounts.js';
import { pathNames, pathParameter, routeOf, type AgentTool, type Parameter, type Route } from './tools.js';

export type Arguments = Readonly<Record<string, unknown>>;

export interface Answer {
  ok: boolean;
  /** The response body, or the API's problem: `{ error, message, problems? }`. */
  body: Record<string, unknown>;
}

type Alternative = NonNullable<AgentTool['alternative']>;

interface Planned {
  method: Route['method'];
  url: string;
  payload?: string;
}

const refused = (message: string): Answer => ({ ok: false, body: { error: 'invalid_request', message } });

/** A parameter's value: what was given, else its default. A refusal is thrown as its sentence. */
function valueOf(args: Arguments, name: string, parameter: Parameter): string | undefined {
  const value = Object.hasOwn(args, name) ? args[name] : parameter.default;
  if (value === undefined && parameter.optional) return undefined;
  if (typeof value !== 'string') throw new Refused(`Give ${name} as a string.`);
  if (parameter.pattern && !parameter.pattern.test(value))
    throw new Refused(`${name} is not valid: ${parameter.schema.description}`);
  return value;
}

class Refused extends Error {}

/** The path with its parameters; only values that match their pattern are put in it. */
function pathOf(tool: AgentTool, route: Route, args: Arguments): string {
  return pathNames(route).reduce((url, name) => {
    const value = valueOf(args, name, pathParameter(tool, name)) as string;
    return url.replace(`{${name}}`, encodeURIComponent(value));
  }, route.path);
}

/** The arguments that are not path or query parameters: the request body's. */
function restOf(args: Arguments, named: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(args).filter(([name]) => !named.includes(name)));
}

/** The alternative operation's request. A POST's body is every argument not in the path; a GET takes the
    argument beside the tool's own query. */
function alternativePlan(tool: AgentTool, args: Arguments, alternative: Alternative): Planned {
  const route = routeOf(alternative.operation);
  if ('parameter' in alternative) {
    const query = { ...tool.query, [alternative.argument]: alternative.parameter };
    return queryPlan({ ...tool, query }, args, route);
  }
  const defaults = Object.entries(tool.query ?? {}).map(([name, p]) => [name, valueOf(args, name, p)]);
  const body = { ...Object.fromEntries(defaults), ...restOf(args, pathNames(route)) };
  return { method: route.method, url: pathOf(tool, route, args), payload: JSON.stringify(body) };
}

function queryOf(tool: AgentTool, args: Arguments): string {
  const pairs = Object.entries(tool.query ?? {}).flatMap(([name, parameter]) => {
    const value = valueOf(args, name, parameter);
    return value === undefined ? [] : [`${name}=${encodeURIComponent(value)}`];
  });
  return pairs.length ? `?${pairs.join('&')}` : '';
}

function plan(tool: AgentTool, args: Arguments): Planned {
  if (tool.alternative && Object.hasOwn(args, tool.alternative.argument))
    return alternativePlan(tool, args, tool.alternative);
  return queryPlan(tool, args, routeOf(tool.operation));
}

function queryPlan(tool: AgentTool, args: Arguments, route: Route): Planned {
  const url = `${pathOf(tool, route, args)}${queryOf(tool, args)}`;
  const rest = restOf(args, [...pathNames(route), ...Object.keys(tool.query ?? {})]);
  const [unknown] = Object.keys(rest);
  if (!tool.body && unknown !== undefined) throw new Refused(`${tool.name} takes no ${unknown.slice(0, 40)}.`);
  return { method: route.method, url, ...(tool.body && { payload: JSON.stringify(rest) }) };
}

/** The planned request, or why the arguments cannot make one. */
function planned(tool: AgentTool, args: Arguments): Planned | Answer {
  try {
    return plan(tool, args);
  } catch (failure) {
    if (failure instanceof Refused) return refused(failure.message);
    // JSON.stringify of a value nested too deeply to write.
    if (failure instanceof RangeError) return refused('The arguments are nested too deeply.');
    // encodeURIComponent of a lone surrogate, in a path or query value.
    if (failure instanceof URIError) return refused('A path or query value is not well-formed Unicode text.');
    throw failure;
  }
}

export async function callTool(
  app: FastifyInstance,
  outer: FastifyRequest,
  tool: AgentTool,
  args: Arguments,
): Promise<Answer> {
  const request = planned(tool, args);
  if ('ok' in request) return request;
  const { method, url, payload } = request;
  const response = await app.inject({
    method,
    url,
    headers: {
      host: outer.headers.host ?? '',
      authorization: outer.headers.authorization ?? '',
      // The same caller address, for refusal limits and audit rows.
      'x-real-ip': client(outer),
      ...(payload !== undefined && { 'content-type': 'application/json' }),
    },
    remoteAddress: outer.ip,
    ...(payload !== undefined && { payload }),
  });
  const ok = response.statusCode < 300;
  return { ok, body: response.body ? response.json<Record<string, unknown>>() : {} };
}
