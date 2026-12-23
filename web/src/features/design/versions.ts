/* How versions are named. A named version is v1, v2, …; a checkpoint after vN belongs to the draft
   of v(N+1), counted from vN. */
import type { DesignResponse } from '@beetle-design/contracts';

export type Version = DesignResponse['head'];

/** The newest named version before `version`, among those listed. */
const namedBefore = (versions: readonly Version[], version: Version) =>
  versions.find((v) => v.name !== null && v.seq < version.seq);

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
    };
  });
}

/** Who made a version, from `installation`, `local`, `user:<id>`, `token:push` or `agent:<name>`. */
export function authorName(by: string): string {
  if (by === 'installation') return 'Beetle Design';
  if (by === 'local') return 'This computer';
  if (by === 'token:push') return 'Agent (push token)';
  if (by.startsWith('agent:')) return `Agent ${by.slice('agent:'.length)}`;
  return by.startsWith('user:') ? 'A team member' : by;
}
