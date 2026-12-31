/* How versions are named. A named version is v1, v2, …; a checkpoint after vN belongs to the draft
   of v(N+1), counted from vN. */
import type { DesignResponse } from '@beetle-design/contracts';
import type { ReadyWorkspace } from './workspace.js';

export type Version = DesignResponse['head'];
export type NamedVersion = Version & { name: string };

/** What the address says of the version to follow the head as it is saved, a draft included. */
export const DRAFT = 'draft';

/** The newest named version among those listed, which are newest first. */
export const newestNamed = (versions: readonly Version[]) => versions.find((v) => v.name !== null);

/** The version a design opens at, when the address names none: the newest named, else the head. */
export const openedAt = ({ versions, head }: DesignResponse) => newestNamed(versions) ?? head;

/** The id of the version an address asks for (`asked`: its `version`); undefined until the versions
    that say which have answered. */
export function askedId(answer: DesignResponse | undefined, asked: string | null): string | undefined {
  if (asked === DRAFT) return answer?.head.id;
  return asked ?? (answer && openedAt(answer).id);
}

/** What an address says of a chosen version: nothing for the one a design opens at, `draft` for a head
    ahead of it, else its id. */
export function inAddress(answer: DesignResponse, { id }: Version): string | undefined {
  if (id === openedAt(answer).id) return undefined;
  return id === answer.head.id ? DRAFT : id;
}

/** What an address says to show the latest that holds what was saved at `seq`: the version a design
    opens at when it does, else the draft. */
export const latestWith = (answer: DesignResponse, seq: number) => (openedAt(answer).seq >= seq ? undefined : DRAFT);

/** The newest named version before `version`, among those listed. */
const namedBefore = (versions: readonly Version[], version: Version) =>
  versions.find((v) => v.name !== null && v.seq < version.seq);

/** Whether a version is behind the one people decide on: the newest named one. A draft after that one
    closes nothing on it. */
export function isOlder({ versions, head }: DesignResponse, version: Version): boolean {
  if (version.id === head.id) return false;
  return version.name === null || versions.some((v) => v.name !== null && v.seq > version.seq);
}

interface Draft {
  name: string;
  checkpoint: number;
}

function draftOf(versions: readonly Version[], version: Version): Draft {
  const before = namedBefore(versions, version);
  const n = before?.name ? Number(before.name.slice(1)) : 0;
  return { name: `v${n + 1}`, checkpoint: version.seq - (before?.seq ?? 0) };
}

/** The picker's and path's label: "v11", or "v12 draft". */
export function versionLabel(versions: readonly Version[], version: Version): string {
  return version.name ?? `${draftOf(versions, version).name} draft`;
}

/** A version by id as the path names it; a checkpoint too old to be listed has no name. */
export function labelOfId(versions: readonly Version[], id: string): string {
  const version = versions.find((v) => v.id === id);
  return version ? versionLabel(versions, version) : 'an earlier checkpoint';
}

/** Why no decision can be made on this version; undefined for a named one. */
export function undecidable(versions: readonly Version[], version: Version): string | undefined {
  if (version.name) return undefined;
  return `${draftOf(versions, version).name} is a draft. Decisions are for named versions.`;
}

/** The status line's label: "v11", or "v12 checkpoint 2". */
export function statusLabel(versions: readonly Version[], version: Version): string {
  if (version.name) return version.name;
  const draft = draftOf(versions, version);
  return `${draft.name} checkpoint ${draft.checkpoint}`;
}

export interface VersionRow {
  version: Version;
  label: string;
  draft: boolean;
  /** How many checkpoints went into it, when the list reaches back far enough to say. */
  checkpoints: number | undefined;
  /** The named version before it: what Compare sets it against. */
  previous: Version | undefined;
}

/** The head (when it is a checkpoint) and every named version, newest first. */
export function pickerRows({ versions, head, total }: DesignResponse): VersionRow[] {
  const listed = versions.filter((v) => v.name !== null || v.id === head.id);
  const complete = versions.length >= total;
  return listed.map((version) => {
    const before = namedBefore(versions, version);
    return {
      version,
      label: version.name ?? draftOf(versions, version).name,
      draft: version.name === null,
      checkpoints: before || complete ? version.seq - (before?.seq ?? 0) : undefined,
      previous: before,
    };
  });
}

/** Who made a version, from `installation`, `local`, `user:<id>`, `token:<id>` or `agent:<name>`;
    `people` names the accounts and tokens. */
export function authorName(by: string, people?: DesignResponse['people']): string {
  if (by === 'installation') return 'Beetle Design';
  if (by === 'local') return 'This computer';
  if (by.startsWith('agent:')) return `Agent ${by.slice('agent:'.length)}`;
  const known = people && Object.hasOwn(people, by) ? people[by]?.name : undefined;
  return known ?? (by.startsWith('user:') ? 'A team member' : 'Agent');
}

/** Why the version on view takes no approval at all: a draft, or an older one. */
export function closedTo({ answer, version, older }: ReadyWorkspace): string | undefined {
  const draft = undecidable(answer.versions, version);
  if (draft) return draft;
  return older ? `${versionLabel(answer.versions, version)} is read only.` : undefined;
}

/** The named version before the one on view, which Compare holds it against. */
export const earlierThan = (versions: readonly Version[], shown: Version) =>
  versions.find((v) => v.name !== null && v.seq < shown.seq);
