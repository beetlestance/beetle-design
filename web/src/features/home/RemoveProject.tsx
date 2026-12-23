import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, deletePath } from '../../app/api.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { isExample, type Project } from './projectGroups.js';

/** Focus goes back to the Remove button; after a removal its row is gone, so to its section's heading,
    then the Projects heading, or the page's when the section went too. */
const returnTo = (opener: HTMLElement, heading: string) => () =>
  opener.isConnected
    ? opener
    : (document.getElementById(heading) ??
      document.getElementById('projects-title') ??
      document.querySelector<HTMLElement>('main h1'));

/** Asks before removing a project, naming it and what goes with it. The installation refuses
    while an upload for the project is open or checked; the dialog then stays open with the reason. */
export interface Removing {
  project: Project;
  /** The Remove button that opened the dialog. */
  opener: HTMLElement;
  /** The id of its section's heading. */
  heading: string;
}

const REVISIONS =
  'every revision, its review with all decisions and comments, and its uploads. Screenshots and thumbnails that no other project uses are deleted too.';

function contentsOf({ kind, latest }: Project): string {
  if (kind !== 'design') return REVISIONS;
  if (!latest) return 'its design files and every version of them.';
  return `its design files and every version of them, and its implementation: ${REVISIONS}`;
}

export function RemoveProject({ removing, onClose }: { removing: Removing; onClose: () => void }) {
  const { project, opener, heading } = removing;
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deletePath(`/projects/${encodeURIComponent(project.id)}`),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['projects'] }),
        client.invalidateQueries({ queryKey: ['activity'] }),
      ]);
      onClose();
    },
  });
  const problem = remove.error instanceof ApiError ? remove.error.message : remove.error ? 'Removing failed.' : '';
  return (
    <ConfirmDialog
      title={`Remove ${project.name}?`}
      confirm="Remove project"
      busyLabel="Removing"
      busy={remove.isPending}
      problem={problem}
      onConfirm={() => remove.mutate()}
      onCancel={onClose}
      returnFocus={returnTo(opener, heading)}
    >
      <p>
        This deletes the project <b>{project.name}</b> from this installation: {contentsOf(project)}
      </p>
      <p>
        {isExample(project)
          ? 'This cannot be undone, and setup does not add the sample back.'
          : project.kind === 'design'
            ? 'This cannot be undone.'
            : 'This cannot be undone. Push the bundle again to bring it back as a new project.'}
      </p>
    </ConfirmDialog>
  );
}
