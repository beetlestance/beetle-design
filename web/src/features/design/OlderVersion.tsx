/* A link can name an older version, and every view keeps it: said at the foot of each view, with the
   way back to the latest one. */
import { Banner } from '../../components/Banner.js';
import { latestWith, statusLabel } from './versions.js';
import { useQueryChange } from './view.js';
import type { Workspace } from './workspace.js';

export function OlderVersion({ workspace: { answer, older, version } }: { workspace: Workspace }) {
  const [, change] = useQueryChange();
  if (!older) return null;
  return (
    <Banner
      tone="warn"
      action={
        <button
          type="button"
          className="btn"
          onClick={() => change({ version: latestWith(answer, version.seq) }, false)}
        >
          Show the latest
        </button>
      }
    >
      You are looking at an older version, {statusLabel(answer.versions, version)}.
    </Banner>
  );
}
