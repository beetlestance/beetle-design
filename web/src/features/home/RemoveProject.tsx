import { useMutation, useQueryClient } from '@tanstack/react-query';
import { checkProjectsResponse } from '@beetle-design/contracts';
import { ApiError, deletePath, getJson } from '../../app/api.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { isExample, type Project } from './projectGroups.js';

/** Focus goes back to the card's menu button; after a removal its card is gone, so to the Projects
    heading. */
const returnTo = (opener: HTMLElement) => () =>
  opener.isConnected ? opener : document.getElementById('projects-title');

/** Asks before removing a project, naming it and what goes with it. The installation refuses
    while an upload for the project is open or checked; the dialog then stays open with the reason. */
export interface Removing {
  project: Project;
  /** The button of the card's menu. */
  opener: HTMLElement;
}

function contentsOf({ kind, latest }: Project): string {
  if (kind !== 'design') return 'its revisions, screenshots, comments and decisions.';
  if (!latest) return 'its designs, comments and decisions.';
  return 'its revisions, screenshots, designs, comments and decisions.';
}

/** Removes the project the dialog was opened for, never a later one with its id. Where no answer
    came, the list says whether it was removed. */
async function removed({ id, createdAt }: Project): Promise<void> {
  const query = new URLSearchParams({ createdAt });
  try {
    await deletePath(`/projects/${encodeURIComponent(id)}?${query}`);
  } catch (error) {
    if (!(error instanceof ApiError && error.code === 'unreachable')) throw error;
    const list = await getJson('/projects', checkProjectsResponse).catch(() => undefined);
    if (!list || list.projects.some((found) => found.id === id && found.createdAt === createdAt)) throw error;
  }
}

interface Props {
  removing: Removing;
  onClose: () => void;
  /** First after a removal, for a page that shows the project to leave. */
  onRemoved?: () => void | Promise<void>;
}

export function RemoveProject({ removing, onClose, onRemoved }: Props) {
  const { project, opener } = removing;
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => removed(project),
    onSuccess: async () => {
      await onRemoved?.();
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
      returnFocus={returnTo(opener)}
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
