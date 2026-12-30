/* A project's settings: its name and the largest text its screens are tried with. Reading takes a
   role on the project, changing them its Admin; each change and its audit row are one transaction.
   Right to left is the design's own and is only read. */
import { allows, roleOn } from '../domain/access.js';
import { DEFAULT_LARGEST_TEXT, isOwnProjectId, visibleName, type LargestText } from '../domain/project.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { ProjectStore } from '../ports/project-store.js';
import { auditOf, type AccessDeps, type Editor } from './access-deps.js';
import { designManifest, openManifest, type DesignDeps } from './design.js';
import { done, forbidden, refused } from './member-changes.js';
import { editorNow } from './tokens.js';

const nameLimit = 120;
const noProject = () => fail(404, 'project_not_found', 'No such project.');

export interface SettingsDeps {
  access: AccessDeps;
  store: Pick<ProjectStore, 'settings'>;
  design: DesignDeps;
}

/** What the design's own files say of right to left; null without a design. */
async function designOf(deps: DesignDeps, project: string): Promise<{ rtl: boolean } | null> {
  const manifest = await designManifest(deps, project, 'head');
  if (!manifest.ok) return null;
  const { version, files } = manifest.value;
  const own = files.filter((file) => file.path === 'design.json');
  const text = (await openManifest(deps, { version, files: own })).files[0]?.text;
  try {
    return { rtl: (JSON.parse(text ?? '{}') as { rtl?: unknown }).rtl === true };
  } catch {
    return { rtl: false };
  }
}

export async function readSettings({ access, store, design }: SettingsDeps, project: string) {
  const found = await store.settings(project);
  if (!found) return noProject();
  const state = await access.access.state(access.now().toISOString());
  const organisation = state.organisations.find((o) => o.id === found.organisation);
  if (!organisation) return noProject();
  const value = {
    name: found.name,
    organisation: { id: organisation.id, name: organisation.name },
    largestText: found.largestText,
    design: found.kind === 'design' ? await designOf(design, project) : null,
  };
  return { ok: true as const, value };
}

export interface SettingsChange {
  name?: string | undefined;
  largestText?: LargestText | undefined;
}

interface Values {
  name: string;
  largestText: LargestText;
}

/** One audit row for each setting that changes. */
function eventsOf(by: { deps: AccessDeps; editor: Editor; project: string }, was: Values, next: Values) {
  const { deps, editor, project } = by;
  const event = (action: 'project_renamed' | 'project_text_changed', detail: string) =>
    auditOf(deps, editor, { action, target: next.name, project, detail });
  const events = [];
  if (next.name !== was.name) events.push(event('project_renamed', `${was.name} is now ${next.name}`));
  if (next.largestText !== was.largestText) {
    const detail = `${next.name}: largest text ${was.largestText} % → ${next.largestText} %`;
    events.push(event('project_text_changed', detail));
  }
  return events;
}

/** Changes what differs; a shipped example's settings stay as they are. */
export function changeSettings(deps: AccessDeps, asked: Editor, id: string, change: SettingsChange) {
  return deps.access.change<Outcome<null>>(deps.now().toISOString(), (state) => {
    const editor = editorNow(state, asked);
    const project = state.projects.find((p) => p.id === id);
    if (!project) return refused(noProject());
    if (!allows(roleOn(editor.standing, id), 'manage')) return refused(forbidden());
    if (isOwnProjectId(id))
      return refused(fail(409, 'example_project', 'The settings of an example cannot be changed.'));
    const name = change.name === undefined ? project.name : visibleName(change.name, nameLimit);
    if (!name)
      return refused(fail(400, 'invalid_request', `Name the project in 1 to ${nameLimit} visible characters.`));
    const before = project.largestText ?? DEFAULT_LARGEST_TEXT;
    const next = { name, largestText: change.largestText ?? before };
    const was = { name: project.name, largestText: before };
    const events = eventsOf({ deps, editor, project: id }, was, next);
    if (events.length === 0) return done(null);
    return done(null, [{ setProject: { project: id, ...next } }, ...events.map((audit) => ({ audit }))]);
  });
}
