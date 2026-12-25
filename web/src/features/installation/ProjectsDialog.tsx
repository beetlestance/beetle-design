import { useRef, useState } from 'react';
import { sendJson } from '../../app/api.js';
import { AccessSheet } from '../../components/AccessSheet.js';
import { memberLabel, roleNames, useAccessChange, type Member, type Project, type ProjectRole } from './member-data.js';

type Picks = Record<string, ProjectRole | ''>;

export interface Picking {
  member: Member;
  /** The role picker chose "Chosen projects": saving takes the every-project role away. */
  chosenOnly: boolean;
  opener: HTMLElement;
}

async function save({ member, chosenOnly, picks }: Picking & { picks: Picks }): Promise<string> {
  const projects = Object.entries(picks).flatMap(([id, role]) => (role ? [{ id, role }] : []));
  const body = chosenOnly ? { role: 'chosen', projects } : { projects };
  await sendJson('PATCH', `/members/${encodeURIComponent(member.id)}`, body);
  return `Saved the projects of ${memberLabel(member)}.`;
}

/** The role on every project that stays after saving. */
const everyOf = ({ member, chosenOnly }: Picking) =>
  !chosenOnly && member.role && member.role !== 'owner' ? member.role : undefined;

function Intro({ picking }: { picking: Picking }) {
  const every = everyOf(picking);
  return (
    <p className="dim">
      {picking.member.email ? `${picking.member.email} · ` : ''}
      {every
        ? `${roleNames[every]} on every project; a project can give more.`
        : 'no role on every project, so only these projects are visible to them.'}
    </p>
  );
}

interface Props {
  picking: Picking;
  projects: readonly Project[];
  /** Only the Owner gives the Admin role. */
  owner: boolean;
  onClose: () => void;
  onDone: (said: string) => void;
}

/** One person's role on each project. */
export function ProjectsDialog({ picking, projects, owner, onClose, onDone }: Props) {
  const first = useRef<HTMLSelectElement>(null);
  const [picks, setPicks] = useState<Picks>(() =>
    // A project taken away reads as no access; saving clears that record.
    Object.fromEntries(picking.member.projects.map((p) => [p.id, p.role === 'none' ? '' : p.role])),
  );
  const change = useAccessChange(save);
  const submit = async () => {
    const said = await change.run({ ...picking, picks }).catch(() => undefined);
    if (said === undefined) return;
    onDone(said);
    onClose();
  };
  const every = everyOf(picking);
  const admin = owner && picking.member.status !== 'invited';
  return (
    <AccessSheet
      title={`${memberLabel(picking.member)} · projects`}
      confirm="Save"
      busy={change.busy}
      problem={change.problem}
      initialFocus={first}
      returnFocus={() => picking.opener}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <Intro picking={picking} />
      <ul className="ac-plist dialog-list">
        {projects.map((project, i) => (
          <li key={project.id}>
            <b>{project.name}</b>
            <select
              ref={i === 0 ? first : undefined}
              aria-label={`Role on ${project.name}`}
              value={picks[project.id] ?? ''}
              onChange={(event) => setPicks({ ...picks, [project.id]: event.target.value as ProjectRole | '' })}
            >
              <option value="">{every ? `As every project (${roleNames[every]})` : 'No access'}</option>
              <option value="viewer">Viewer</option>
              <option value="reviewer">Reviewer</option>
              <option value="admin" disabled={!admin}>
                Admin
              </option>
            </select>
          </li>
        ))}
      </ul>
      <p className="dim">
        An Admin of a project uploads and edits designs there, manages its Reviewers and Viewers and can remove it. Only
        the Owner gives that role. A change applies on their next request.
      </p>
    </AccessSheet>
  );
}
