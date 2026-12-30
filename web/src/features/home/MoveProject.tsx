/* Move a project to another organisation, saying first who gains, changes and loses access. */
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkProjectMoveResponse, type ProjectMoveResponse } from '@beetle-design/contracts';
import { useAccount, type Organisation } from '../../app/account.js';
import { getJson, sendJson } from '../../app/api.js';
import { useOrganisationsChanged } from '../../app/organisations.js';
import { AccessSheet } from '../../components/AccessSheet.js';
import { Picker } from '../../components/Picker.js';
import { problemOf, roleNames } from '../installation/member-data.js';
import type { Project } from './projectGroups.js';

export interface Moving {
  project: Project;
  /** The button of the card's menu. */
  opener: HTMLElement;
  targets: readonly Organisation[];
}

const pathOf = (project: Project) => `/projects/${encodeURIComponent(project.id)}/move`;

const useMove = (project: Project, target: string) =>
  useQuery({
    queryKey: ['move', project.id, target],
    queryFn: () => getJson(`${pathOf(project)}?organisation=${encodeURIComponent(target)}`, checkProjectMoveResponse),
    // What it says must be what is true when Move is pressed.
    staleTime: 0,
  });

function Who({ title, people }: { title: string; people: readonly { id: string; name: string; said: string }[] }) {
  if (people.length === 0) return null;
  return (
    <section className="ac-who">
      <h3>{title}</h3>
      <ul>
        {people.map((person) => (
          <li key={person.id}>
            <b>{person.name}</b>
            <span>{person.said}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A person who never gave a name is shown by their id. */
const named = (p: { id: string; name: string | null }) => ({ id: p.id, name: p.name ?? p.id });

function Changes({ move }: { move: ProjectMoveResponse }) {
  const gain = move.gain.map((p) => ({ ...named(p), said: roleNames[p.role] }));
  const change = move.change.map((p) => ({ ...named(p), said: `${roleNames[p.from]} → ${roleNames[p.to]}` }));
  const lose = move.lose.map((p) => ({
    ...named(p),
    said: `${roleNames[p.role]}${p.projectOnly ? ', on this project only' : ''}`,
  }));
  if (gain.length + change.length + lose.length === 0) return <p>Nobody gains, changes or loses access.</p>;
  return (
    // A box that scrolls has to take focus, or a keyboard cannot reach what is below.
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex
    <div className="ac-wholist dialog-list" tabIndex={0} role="group" aria-label="What changes">
      <Who title="Will gain access" people={gain} />
      <Who title="Will have another role" people={change} />
      <Who title="Will lose access" people={lose} />
    </div>
  );
}

type Owners = ProjectMoveResponse['needsOwner'];

/** A move drops the roles given on the project alone, and only the Owner removes an Admin's. */
function NeedsOwner({ people }: { people: Owners }) {
  const names = people.map((p) => named(p).name);
  const who = new Intl.ListFormat('en-GB').format(names);
  return (
    <p className="up-problem">
      Only the Owner can move this project. {who} {names.length === 1 ? 'is' : 'are'} Admin of this project alone, and a
      move removes that.
    </p>
  );
}

/** What pressing Move will do. */
function Outcome({ move }: { move?: ProjectMoveResponse | undefined }) {
  // With local access there are no people whose access could change.
  const people = useAccount().data?.access !== 'local';
  return (
    <>
      {people && move && <Changes move={move} />}
      <p className="dim ac-after">
        {people && 'The Owner and installation Admins keep access. '}Links to the project stay the same.
      </p>
    </>
  );
}

/** Moves once; the card leaves with the organisation it was in, so focus goes to the heading. */
function useConfirm({ moving: { project }, onClose, onMoved }: Props, target: string) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = useOrganisationsChanged();
  const submit = async () => {
    setBusy(true);
    setProblem('');
    try {
      await sendJson('POST', pathOf(project), { organisation: target });
      await changed();
      (onMoved ?? onClose)();
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };
  return { busy, problem, submit };
}

interface Props {
  moving: Moving;
  onClose: () => void;
  /** After a move, in place of closing. */
  onMoved?: () => void;
}

export function MoveProject(props: Props) {
  const { moving, onClose } = props;
  const { project, opener, targets } = moving;
  const [target, setTarget] = useState(targets[0]?.id ?? '');
  const move = useMove(project, target);
  const { busy, problem, submit } = useConfirm(props, target);
  const first = useRef<HTMLDivElement>(null);
  const needsOwner = move.data?.needsOwner ?? [];
  // A move nobody here may make offers no choice and no Move: it says why, and closes.
  const blocked = needsOwner.length > 0;
  return (
    <AccessSheet
      title={blocked ? `Move ${project.name}` : `Move ${project.name} to another organisation`}
      confirm={blocked ? undefined : 'Move project'}
      busy={busy}
      incomplete={!move.data}
      problem={problem || (move.error ? problemOf(move.error) : '')}
      initialFocus={first}
      returnFocus={() => (opener.isConnected ? opener : document.getElementById('projects-title'))}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      {blocked ? (
        <div ref={first} tabIndex={-1}>
          <NeedsOwner people={needsOwner} />
        </div>
      ) : (
        <>
          <div className="ac-field" ref={first} tabIndex={-1}>
            <span className="ac-label">Move to</span>
            <Picker
              label="Move to"
              value={target}
              options={targets.map((o) => ({ value: o.id, name: o.name }))}
              onPick={setTarget}
            />
          </div>
          <Outcome move={move.data} />
        </>
      )}
    </AccessSheet>
  );
}
