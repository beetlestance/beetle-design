/* The fields that say what a person gets: a role, and which projects it covers. */
import { DialogList } from '../../components/DialogList.js';
import { Picker, type Option } from '../../components/Picker.js';
import { roleHelp, roleNames, type ProjectRole } from '../installation/member-data.js';
import type { Picks, Project } from './data.js';

/** The roles this person may give: only the Owner gives Admin. */
export const grantable = (owner: boolean): ProjectRole[] =>
  owner ? ['reviewer', 'viewer', 'admin'] : ['reviewer', 'viewer'];

export function RoleRadios(props: { role: ProjectRole; owner: boolean; onRole: (role: ProjectRole) => void }) {
  return (
    <fieldset className="ac-field">
      <legend>Role</legend>
      {grantable(props.owner).map((role) => (
        <label key={role} className="ac-check">
          <input type="radio" name="role" checked={props.role === role} onChange={() => props.onRole(role)} />
          <span>
            {roleNames[role]}
            <span className="dim">{roleHelp[role]}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

interface ScopeProps {
  projects: readonly Project[];
  /** Null: every project. */
  chosen: ReadonlySet<string> | null;
  onChosen: (chosen: ReadonlySet<string> | null) => void;
}

/** Every project of the organisation, or the ones ticked. */
export function Scope({ projects, chosen, onChosen }: ScopeProps) {
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChosen(next);
  };
  return (
    <fieldset className="ac-field">
      <legend>Projects</legend>
      <div className="seg tray" role="group" aria-label="Where">
        <button type="button" aria-pressed={!chosen} onClick={() => onChosen(null)}>
          Every project in it
        </button>
        <button type="button" aria-pressed={!!chosen} onClick={() => onChosen(chosen ?? new Set())}>
          Chosen projects
        </button>
      </div>
      {chosen && projects.length === 0 && <p className="dim">This organisation has no projects yet.</p>}
      {chosen && (
        <div className="ac-grid dialog-list">
          {projects.map((project) => (
            <label key={project.id} className="ac-check">
              <input type="checkbox" checked={chosen.has(project.id)} onChange={() => toggle(project.id)} />
              <span>{project.name}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

interface RolesProps {
  projects: readonly Project[];
  picks: Picks;
  owner: boolean;
  /** What a project without a role of its own gives, when the person has one on the organisation. */
  every?: ProjectRole | undefined;
  onPicks: (picks: Picks) => void;
}

/** One row a project, each with its own role. */
export function ProjectRoles({ projects, picks, owner, every, onPicks }: RolesProps) {
  const options: Option<ProjectRole | ''>[] = [
    { value: '', name: every ? `${roleNames[every]}, as every project` : 'No access' },
    { value: 'viewer', name: 'Viewer' },
    { value: 'reviewer', name: 'Reviewer' },
    {
      value: 'admin',
      name: 'Admin',
      off: owner ? undefined : 'Only the Owner gives the Admin role',
      offStatus: 'Owner only',
    },
  ];
  if (projects.length === 0) return <p className="dim">This organisation has no projects yet.</p>;
  return (
    <DialogList label="Role on each project" className="ac-projlist">
      {projects.map((project) => (
        <li key={project.id} className="ac-projrow">
          <span>{project.name}</span>
          <Picker
            label={`Role on ${project.name}`}
            heading="Role"
            value={picks[project.id] ?? ''}
            options={options}
            onPick={(role) => onPicks({ ...picks, [project.id]: role })}
          />
        </li>
      ))}
    </DialogList>
  );
}
