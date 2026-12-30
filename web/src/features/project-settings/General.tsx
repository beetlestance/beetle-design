/* The General tab: the project's name, its organisation and removing it. Move and Remove are Home's
   own dialogs, shown to whom Home offers them; after either, Home. */
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Organisation } from '../../app/account.js';
import { SetRow } from '../../components/SetRow.js';
import { MoveProject, type Moving } from '../home/MoveProject.js';
import type { Project } from '../home/projectGroups.js';
import { RemoveProject, type Removing } from '../home/RemoveProject.js';
import { problemOf } from '../installation/member-data.js';
import { useSettingsChange, type ProjectSettings } from './data.js';

interface Props {
  project: Project;
  settings: ProjectSettings;
  /** Whether this person may change the name; else it is said in words. */
  change: boolean;
  /** Where the project may be moved; none where Home offers no Move. */
  targets: readonly Organisation[];
  remove: boolean;
}

type Save = ReturnType<typeof useSettingsChange>;

function Name({ name: saved, save }: { name: string; save: Save }) {
  const [name, setName] = useState(saved);
  const wanted = name.trim();
  const off = save.isPending || !wanted || wanted === saved;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!off) save.mutate({ name: wanted }, { onSuccess: (settings) => setName(settings.name) });
  };
  return (
    <SetRow
      label="Name"
      action={
        <button type="submit" form="project-name" className="btn" aria-disabled={off}>
          Save
        </button>
      }
    >
      <form id="project-name" onSubmit={submit}>
        <input
          className="vw-input set-field"
          type="text"
          aria-label="Name"
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
        />
      </form>
      <p className="sr-only" role="status">
        {save.isSuccess ? 'Saved.' : ''}
      </p>
    </SetRow>
  );
}

function Move({ project, settings, targets }: Pick<Props, 'project' | 'settings' | 'targets'>) {
  const [moving, setMoving] = useState<Moving>();
  const button = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const action = targets.length > 0 && (
    <button
      ref={button}
      type="button"
      className="btn ghost"
      aria-haspopup="dialog"
      onClick={() => button.current && setMoving({ project, opener: button.current, targets })}
    >
      Move
    </button>
  );
  return (
    <SetRow label="Organisation" action={action || undefined}>
      {settings.organisation.name}
      {action && <p className="dim">Moving the project changes who has access. Links to it stay the same.</p>}
      {moving && (
        <MoveProject moving={moving} onClose={() => setMoving(undefined)} onMoved={() => void navigate('/')} />
      )}
    </SetRow>
  );
}

function Remove({ project }: { project: Project }) {
  const [removing, setRemoving] = useState<Removing>();
  const button = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  return (
    <SetRow
      label="Remove this project"
      action={
        <button
          ref={button}
          type="button"
          className="btn ghost"
          aria-haspopup="dialog"
          onClick={() => button.current && setRemoving({ project, opener: button.current })}
        >
          Remove
        </button>
      }
    >
      Deletes its versions, screenshots, comments and decisions. This cannot be undone.
      {removing && (
        <RemoveProject removing={removing} onClose={() => setRemoving(undefined)} onRemoved={() => navigate('/')} />
      )}
    </SetRow>
  );
}

export function General({ project, settings, change, targets, remove }: Props) {
  const save = useSettingsChange(project.id);
  return (
    <>
      {save.error && (
        <p className="up-problem" role="alert">
          Not saved: {problemOf(save.error)}
        </p>
      )}
      <div className="hp-list settings">
        {change ? <Name name={settings.name} save={save} /> : <SetRow label="Name">{settings.name}</SetRow>}
        <Move project={{ ...project, name: settings.name }} settings={settings} targets={targets} />
        {remove && <Remove project={{ ...project, name: settings.name }} />}
      </div>
    </>
  );
}
