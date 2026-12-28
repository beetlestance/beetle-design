/* Handing off a named version (D6): `handoff.json`, and the files of its .zip. Made when asked for and
   never stored; the same version, decisions, comments and sorted breaks give the same files. */
import { flatOf, flatPath } from '@beetle-design/contracts/folders';
import { tokensCss, type DesignFile, type DesignStates, type DesignTokens } from '@beetle-design/contracts';
import type { DesignText } from '../domain/design.js';
import type { Files } from '../domain/handoff-parts.js';
import {
  handoffOf,
  parsed,
  type HandoffData,
  type HandoffParts,
  type HandoffSource,
  type NamedVersion,
} from '../domain/handoff.js';
import { previewOf } from '../domain/handoff-preview.js';
import { readmeOf } from '../domain/handoff-readme.js';
import { fail, type Outcome } from '../domain/upload.js';
import { approvalsAt } from './moved-approvals.js';
import { stateDecisions } from './state-decisions.js';
import type { DesignReviewDeps } from './design-review.js';
import { readDesignFiles } from './design.js';

export interface HandoffDeps extends DesignReviewDeps {
  /** Where people open the viewer, and where programs reach the API. */
  viewer: string;
  programs: string;
  /** preview.html as the web build made it, without a version's data. */
  previewPage: string;
}

export interface HandoffRequest {
  project: string;
  /** A named version, by name (v3) or id. */
  version: string;
  /** Include the screens that are not approved. */
  all: boolean;
}

export interface Handoff {
  data: HandoffData;
  /** Every file of the .zip, handoff.json too; empty when no screen is in it. */
  files: DesignText[];
}

const filesOf = (files: readonly DesignText[]): Files => new Map(files.map((f) => [f.path, f.text]));

async function versionNamed(
  deps: HandoffDeps,
  project: string,
  version: string,
  names: readonly NamedVersion[],
): Promise<Outcome<NamedVersion>> {
  const found = names.find((v) => v.id === version || v.name === version);
  if (found) return { ok: true, value: found };
  if (await deps.designs.version(project, version))
    return fail(409, 'not_named', 'Only a named version can be handed off; this one is a checkpoint.');
  return fail(404, 'version_not_found', 'No such version of this design.');
}

/** The files of the versions the states are approved at. */
async function approvedFiles(
  deps: HandoffDeps,
  project: string,
  decisions: HandoffSource['decisions'],
): Promise<Outcome<Map<string, Files>>> {
  const out = new Map<string, Files>();
  for (const { decision, version } of decisions) {
    if (decision !== 'approved' || out.has(version)) continue;
    const read = await readDesignFiles(deps, project, version);
    if (!read.ok) return read;
    out.set(version, flatOf(filesOf(read.value.files)));
  }
  return { ok: true, value: out };
}

/** What a handoff is made from, with the version's files as they are written. */
type Source = HandoffSource & { written: Files };

async function sourceOf(deps: HandoffDeps, request: HandoffRequest): Promise<Outcome<Source>> {
  const project = await deps.designs.design(request.project);
  if (!project) return fail(404, 'project_not_found', 'No such design.');
  const names = await deps.designs.named(project.id);
  const version = await versionNamed(deps, project.id, request.version, names);
  if (!version.ok) return version;
  const read = await readDesignFiles(deps, project.id, version.value.id);
  if (!read.ok) return read;
  const review = await deps.designReviews.read(project.id);
  const { comments, sorted } = review;
  const decided = await stateDecisions(deps, project.id, review.decisions);
  const stored = { decisions: decided, comments, parts: review.parts };
  const { decisions, lapsed } = await approvalsAt(deps, project.id, read.value.version, stored);
  const approved = await approvedFiles(deps, project.id, decisions);
  if (!approved.ok) return approved;
  return {
    ok: true,
    value: {
      ...{ project, comments, decisions, sorted },
      version: version.value,
      files: flatOf(filesOf(read.value.files)),
      written: filesOf(read.value.files),
      names: new Map(names.map((v) => [v.id, v])),
      ...{ approved: approved.value, lapsed },
      all: request.all,
      viewer: deps.viewer,
      programs: deps.programs,
    },
  };
}

/** The version's own files for the screens in the handoff; states.json without the others. */
function designFiles({ files, written }: Source, { data, components }: HandoffParts): Files {
  const kept = new Set(data.screens.map((s) => s.id));
  const states = parsed<DesignStates | null>(written, 'states.json');
  const screens = Object.fromEntries(Object.entries(states?.screens ?? {}).filter(([id]) => kept.has(id)));
  const known = new Set(Object.keys(parsed<DesignStates>(files, 'states.json').screens));
  const isKept = (path: string) => {
    const read = flatPath(path);
    const screen = /^screens\/(.+)\.html$/.exec(read)?.[1];
    // Words may be written under the name of no screen.
    if (screen !== undefined) return kept.has(screen) || !known.has(screen);
    return !read.startsWith('components/') || components.has(read);
  };
  const own = `${JSON.stringify({ screens }, null, 2)}\n`;
  return new Map(
    [...written]
      .filter(([path]) => isKept(path))
      .map(([path, text]) => [path, path === 'states.json' && data.leftOut.length > 0 ? own : text]),
  );
}

export async function readHandoff(deps: HandoffDeps, request: HandoffRequest): Promise<Outcome<Handoff>> {
  const source = await sourceOf(deps, request);
  if (!source.ok) return source;
  const { files, version } = source.value;
  const parts = handoffOf(source.value);
  if (parts.data.screens.length === 0) return { ok: true, value: { data: { ...parts.data, files: [] }, files: [] } };
  const css = `/* The tokens of ${request.project} ${version.name} as custom properties, one block for each skin. */\n${tokensCss(parsed<DesignTokens>(files, 'tokens.json'))}`;
  const design = designFiles(source.value, parts);
  const { name } = parsed<DesignFile>(files, 'design.json');
  const rest = [
    { path: 'preview.html', text: previewOf(deps.previewPage, parts.data, name, design) },
    { path: 'tokens.css', text: css },
    ...[...design].map(([path, text]) => ({ path: `design/${path}`, text })),
  ];
  const paths = ['README.md', 'handoff.json', ...rest.map((f) => f.path)];
  const data: HandoffData = { ...parts.data, files: paths };
  const readme = readmeOf(data, name);
  return {
    ok: true,
    value: {
      data,
      files: [
        { path: 'README.md', text: readme },
        { path: 'handoff.json', text: `${JSON.stringify(data, null, 2)}\n` },
        ...rest,
      ],
    },
  };
}

/** Its files, or why there are none: nothing is approved, and the others were not asked for. */
export async function readHandoffFiles(deps: HandoffDeps, request: HandoffRequest): Promise<Outcome<Handoff>> {
  const handoff = await readHandoff(deps, request);
  if (!handoff.ok || handoff.value.files.length > 0) return handoff;
  const { name } = handoff.value.data.version;
  return fail(409, 'nothing_approved', `No screen is approved at ${name}. screens=all includes those that are not.`);
}
