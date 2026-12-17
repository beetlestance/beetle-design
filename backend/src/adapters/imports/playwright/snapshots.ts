/* Playwright's screenshot baselines: `<spec file>-snapshots/<name>-<project>-<platform>.png`,
   the default snapshotPathTemplate. The project part is matched against known project names. */
import { join, sep } from 'node:path';
import { plural, type Capture, type Found } from './capture.js';
import { configName, platforms, type PlaywrightConfig } from './config.js';
import { fileInside, listFiles } from './files.js';
import { sanitizedProject } from './ids.js';

/** The projects `npm init playwright` writes, assumed when there is no `projects` map. */
export const defaultProjects = ['chromium', 'firefox', 'webkit', 'Mobile Chrome', 'Mobile Safari'];

const suffix = '-snapshots';
const platformPattern = new RegExp(`^(.+)-(${platforms.join('|')})$`);

interface Parsed {
  name: string;
  project: string;
}

function parseName(rel: string, stem: string, projects: readonly string[], platform?: string): Parsed | 'other' {
  const match = platformPattern.exec(stem);
  if (!match)
    throw new Error(`${rel} does not end in -<project>-<platform>.png with platform ${platforms.join(', ')}.`);
  if (platform && match[2] !== platform) return 'other';
  const rest = match[1] as string;
  const named = projects
    .filter((p) => p !== '' && rest.endsWith(`-${sanitizedProject(p)}`))
    .sort((a, b) => sanitizedProject(b).length - sanitizedProject(a).length)[0];
  if (named !== undefined) return { name: rest.slice(0, -sanitizedProject(named).length - 1), project: named };
  if (projects.includes('')) return { name: rest, project: '' };
  const known = projects.map((p) => `"${p}"`).join(', ');
  throw new Error(
    `${rel} names no known Playwright project (known: ${known}); map its project under "projects" in ${configName}.`,
  );
}

/** Where a path sits in a snapshot folder: the spec file and the snapshot's name, or nothing. */
function placeOf(rel: string): { file: string; stem: string } | undefined {
  const parts = rel.split(sep);
  const at = parts.findIndex((part, i) => i < parts.length - 1 && part.endsWith(suffix) && part !== suffix);
  if (at < 0) return undefined;
  const folder = parts[at] as string;
  return {
    file: [...parts.slice(0, at), folder.slice(0, -suffix.length)].join('/'),
    stem: parts.slice(at + 1).join('/'),
  };
}

/** Screenshots from every snapshot folder under `root` (a real path). */
export async function readSnapshots(root: string, config: PlaywrightConfig): Promise<Found> {
  const projects = config.projects ? Object.keys(config.projects) : defaultProjects;
  const captures: Capture[] = [];
  let other = 0;
  let notPng = 0;
  for (const rel of await listFiles(root)) {
    const place = placeOf(rel);
    if (!place) continue;
    if (!place.stem.endsWith('.png')) {
      notPng++;
      continue;
    }
    const parsed = parseName(rel, place.stem.slice(0, -4), projects, config.platform);
    if (parsed === 'other') {
      other++;
      continue;
    }
    const source = await fileInside(root, join(root, rel), rel);
    captures.push({
      file: place.file,
      titlePath: [parsed.name],
      project: parsed.project,
      name: '',
      source,
      label: rel,
      scans: [],
    });
  }
  const notes = [
    notPng ? `Left out ${plural(notPng, 'file')} in snapshot folders that ${notPng === 1 ? 'is' : 'are'} not PNG.` : '',
    other ? `Left out ${plural(other, 'snapshot')} for platforms other than ${config.platform}.` : '',
  ].filter(Boolean);
  const runs = captures.map((c) => ({ file: c.file, titlePath: c.titlePath, project: c.project, failed: false }));
  return { captures, runs, fixmes: [], skipped: [], input: 'snapshot folders', inputs: [], notes };
}
