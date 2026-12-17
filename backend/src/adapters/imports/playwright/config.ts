/* The optional beetle-design.playwright.json: product name, results file, platform, and which
   viewport and skin each Playwright project stands for. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { exists, fileInside } from './files.js';
import { slug } from './ids.js';

export const configName = 'beetle-design.playwright.json';

export interface ProjectMapping {
  viewport: string;
  skin: string;
  width?: number;
}

export interface PlaywrightConfig {
  product?: string;
  /** The JSON reporter's file, relative to the folder; else `results.json`, else the only JSON file at the top. */
  results?: string;
  /** Snapshot folders only: keep this platform's snapshots, skip the others. */
  platform?: Platform;
  projects?: Record<string, ProjectMapping>;
}

/** Where a project's shots go: its viewport, skin, viewport label and (optional) width. */
export interface Placement extends ProjectMapping {
  label: string;
}

export const platforms = ['linux', 'darwin', 'win32'] as const;
type Platform = (typeof platforms)[number];

const shortId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function unknownKey(value: Record<string, unknown>, allowed: readonly string[], where: string): void {
  const extra = Object.keys(value).find((key) => !allowed.includes(key));
  if (extra) throw new Error(`${where} has an unknown key "${extra}"; allowed: ${allowed.join(', ')}.`);
}

function mapping(name: string, value: unknown): ProjectMapping {
  const where = `${configName}: project "${name}"`;
  if (!isObject(value)) throw new Error(`${where} must be an object with viewport and skin.`);
  unknownKey(value, ['viewport', 'skin', 'width'], where);
  for (const key of ['viewport', 'skin'] as const)
    if (typeof value[key] !== 'string' || !shortId.test(value[key]))
      throw new Error(`${where} needs a ${key}: 1 to 32 letters, digits, dots, dashes or underscores.`);
  const { width } = value;
  if (width !== undefined && (!Number.isInteger(width) || (width as number) < 1 || (width as number) > 16384))
    throw new Error(`${where} has a width that is not a whole number from 1 to 16384.`);
  return {
    viewport: value.viewport as string,
    skin: value.skin as string,
    ...(width ? { width: width as number } : {}),
  };
}

function projects(value: unknown): Record<string, ProjectMapping> {
  if (!isObject(value)) throw new Error(`${configName}: "projects" must map project names to {viewport, skin}.`);
  return Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, mapping(name, entry)]));
}

function text(value: unknown, key: string, max: number): string {
  if (typeof value !== 'string' || !value || value.length > max)
    throw new Error(`${configName}: "${key}" must be text of 1 to ${max} characters.`);
  return value;
}

/** Checks a parsed config; every problem is a sentence naming the key. */
export function checkConfig(value: unknown): PlaywrightConfig {
  if (!isObject(value)) throw new Error(`${configName} must hold one JSON object.`);
  unknownKey(value, ['product', 'results', 'platform', 'projects'], configName);
  if (value.platform !== undefined && !platforms.includes(value.platform as Platform))
    throw new Error(`${configName}: "platform" must be one of ${platforms.join(', ')}.`);
  return {
    ...(value.product !== undefined ? { product: text(value.product, 'product', 120) } : {}),
    ...(value.results !== undefined ? { results: text(value.results, 'results', 1024) } : {}),
    ...(value.platform !== undefined ? { platform: value.platform as Platform } : {}),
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

/**
 * Where a project's shots go. With a `projects` map every project must be in it; without
 * one, each project is its own viewport (its name as a slug) in one skin, `default`.
 */
export function place(config: PlaywrightConfig, project: string): Placement {
  if (!config.projects) {
    const viewport = slug(project).slice(0, 32).replace(/-+$/, '') || 'default';
    return { viewport, skin: 'default', label: project || 'Default' };
  }
  const found = Object.hasOwn(config.projects, project) ? config.projects[project] : undefined;
  if (!found) {
    const known = Object.keys(config.projects).map((name) => `"${name}"`);
    throw new Error(
      `Playwright project "${project}" has no entry under "projects" in ${configName} (it has ${known.join(', ') || 'none'}); add one with its viewport and skin.`,
    );
  }
  return { ...found, label: found.viewport.charAt(0).toUpperCase() + found.viewport.slice(1) };
}
