/* The optional beetle-design.playwright.json: product name, results file, platform, names for
   screenshot widths, and, for a project that is not a skin, its viewport and skin. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { exists, fileInside } from './files.js';
import { slug } from './ids.js';

export const configName = 'beetle-design.playwright.json';

export interface ProjectMapping {
  viewport?: string;
  skin?: string;
  width?: number;
}

export interface PlaywrightConfig {
  product?: string;
  /** The JSON reporter's file, relative to the folder; else `results.json`, else the only JSON file at the top. */
  results?: string;
  /** Snapshot folders only: keep this platform's snapshots, skip the others. */
  platform?: Platform;
  /** Names for screenshot widths, such as `{ "1280": "laptop" }`. */
  viewports?: Record<string, string>;
  projects?: Record<string, ProjectMapping>;
}

/** Where a project's shots go: its skin, and its viewport when the config names one. */
export interface Placement {
  skin: string;
  skinLabel: string;
  viewport?: { id: string; label: string; width: number | undefined };
}

export const platforms = ['linux', 'darwin', 'win32'] as const;
type Platform = (typeof platforms)[number];

const shortId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isShortId = (value: unknown) => typeof value === 'string' && shortId.test(value);
const isWidth = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 16384;
export const titleCase = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

function unknownKey(value: Record<string, unknown>, allowed: readonly string[], where: string): void {
  const extra = Object.keys(value).find((key) => !allowed.includes(key));
  if (extra) throw new Error(`${where} has an unknown key "${extra}"; allowed: ${allowed.join(', ')}.`);
}

function mapping(name: string, value: unknown): ProjectMapping {
  const where = `${configName}: project "${name}"`;
  if (!isObject(value)) throw new Error(`${where} must be an object with a viewport, a skin or both.`);
  unknownKey(value, ['viewport', 'skin', 'width'], where);
  for (const key of ['viewport', 'skin'] as const)
    if (value[key] !== undefined && !isShortId(value[key]))
      throw new Error(`${where} has a ${key} that is not 1 to 32 letters, digits, dots, dashes or underscores.`);
  if (value.width !== undefined && (!isWidth(value.width) || value.viewport === undefined))
    throw new Error(`${where} has a width that is not a whole number from 1 to 16384 for its viewport.`);
  // Every key is checked above; undefined ones are dropped.
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as ProjectMapping;
}

function projects(value: unknown): Record<string, ProjectMapping> {
  if (!isObject(value)) throw new Error(`${configName}: "projects" must map project names to {viewport, skin}.`);
  return Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, mapping(name, entry)]));
}

function viewportNames(value: unknown): Record<string, string> {
  if (!isObject(value)) throw new Error(`${configName}: "viewports" must map widths to names.`);
  for (const [width, name] of Object.entries(value)) {
    if (!/^[1-9][0-9]{0,4}$/.test(width) || !isWidth(Number(width)))
      throw new Error(`${configName}: "viewports" has a key "${width}" that is not a width from 1 to 16384.`);
    if (typeof name !== 'string' || !shortId.test(name))
      throw new Error(
        `${configName}: the name for width ${width} is not 1 to 32 letters, digits, dots, dashes or underscores.`,
      );
  }
  return value as Record<string, string>;
}

function text(value: unknown, key: string, max: number): string {
  if (typeof value !== 'string' || !value || value.length > max)
    throw new Error(`${configName}: "${key}" must be text of 1 to ${max} characters.`);
  return value;
}

/** Checks a parsed config; every problem is a sentence naming the key. */
export function checkConfig(value: unknown): PlaywrightConfig {
  if (!isObject(value)) throw new Error(`${configName} must hold one JSON object.`);
  unknownKey(value, ['product', 'results', 'platform', 'viewports', 'projects'], configName);
  if (value.platform !== undefined && !platforms.includes(value.platform as Platform))
    throw new Error(`${configName}: "platform" must be one of ${platforms.join(', ')}.`);
  return {
    ...(value.product !== undefined ? { product: text(value.product, 'product', 120) } : {}),
    ...(value.results !== undefined ? { results: text(value.results, 'results', 1024) } : {}),
    ...(value.platform !== undefined ? { platform: value.platform as Platform } : {}),
    ...(value.viewports !== undefined ? { viewports: viewportNames(value.viewports) } : {}),
    ...(value.projects !== undefined ? { projects: projects(value.projects) } : {}),
  };
}

/** The folder's config, or an empty one when the folder has none. */
export async function readConfig(root: string): Promise<PlaywrightConfig> {
  const path = join(root, configName);
  if (!(await exists(path))) return {};
  const file = await fileInside(root, path, configName);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(file, 'utf8'));
  } catch (cause) {
    throw new Error(`Cannot read ${path} as JSON: ${(cause as Error).message}`, { cause });
  }
  return checkConfig(parsed);
}

/** Names for the usual screenshot widths. */
const knownWidths: Record<number, string> = { 390: 'phone', 834: 'tablet', 1440: 'desktop', 2560: 'ultrawide' };
const namedWidths = new Map(Object.entries(knownWidths).map(([width, name]) => [name, Number(width)]));

/** Where a project's shots go: the project is the skin unless the config maps it to another. */
export function place(config: PlaywrightConfig, project: string): Placement {
  const mapped = config.projects && Object.hasOwn(config.projects, project) ? config.projects[project] : undefined;
  const skin: Placement = mapped?.skin
    ? { skin: mapped.skin, skinLabel: titleCase(mapped.skin) }
    : { skin: slug(project).slice(0, 32).replace(/-+$/, '') || 'default', skinLabel: project || 'Default' };
  const id = mapped?.viewport;
  if (!id) return skin;
  return { ...skin, viewport: { id, label: titleCase(id), width: mapped.width ?? namedWidths.get(id) } };
}

/** The viewport a screenshot of this width belongs to: the config's name, a known width's name,
    or the width itself ("1280 px"). */
export function viewportOf(config: PlaywrightConfig, width: number): { id: string; label: string; width: number } {
  const name = config.viewports?.[String(width)] ?? knownWidths[width];
  if (name) return { id: name, label: titleCase(name), width };
  return { id: `${width}px`, label: `${width.toLocaleString('en')} px`, width };
}
