/* Home's projects: the title, search, quick chips and the cards, or why there is none. */
import { useState, type ReactNode } from 'react';
import type { SessionResponse } from '@beetle-design/contracts';
import { roleOn, useAccount, type Organisation } from '../../app/account.js';
import { keptAway, useKept } from '../design/kept.js';
import { ProjectCard } from './ProjectCard.js';
import type { Project } from './projectGroups.js';
import { MoveProject, type Moving } from './MoveProject.js';
import { RemoveProject, type Removing } from './RemoveProject.js';
import { counted, filters, under, type Filter } from './tally.js';
import { Message } from '../../components/Message.js';

interface BarProps {
  projects: readonly Project[];
  query: string;
  filter: Filter;
  onQuery: (query: string) => void;
  onFilter: (filter: Filter) => void;
  action: ReactNode;
}

function HomeBar({ projects, query, filter, onQuery, onFilter, action }: BarProps) {
  return (
    <div className="home-bar">
      <div className="home-title">
        <h1 id="projects-title" tabIndex={-1}>
          Projects
        </h1>
      </div>
      <input
        className="vw-input home-search"
        type="search"
        aria-label="Search projects"
        placeholder="Search projects"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />
      <div className="home-chips" role="group" aria-label="Show">
        {filters.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className="dz-chip"
            aria-pressed={filter === key}
            onClick={() => onFilter(key)}
          >
            {label}
            {projects.length > 0 && (
              <span className="home-n"> {projects.filter((p) => under(key, p)).length.toLocaleString()}</span>
            )}
          </button>
        ))}
      </div>
      {action && <div className="home-action">{action}</div>}
    </div>
  );
}

/** Where a project may go: moving takes an Admin of the organisation it is in and of another. */
function targetsOf(session: SessionResponse | undefined, project: Project): Organisation[] {
  const admin = session?.organisations.filter((o) => o.role === 'admin') ?? [];
  if (!admin.some((o) => o.id === project.organisation)) return [];
  return admin.filter((o) => o.id !== project.organisation);
}

/** The cards, most recent activity first, with the Move and Remove dialogs. */
function Cards({ projects }: { projects: readonly Project[] }) {
  const session = useAccount().data;
  const [removing, setRemoving] = useState<Removing>();
  const [moving, setMoving] = useState<Moving>();
  // A card's picture is a whole page: far fewer are kept than the Matrix keeps cells.
  const kept = useKept(Math.ceil(keptAway() / 9));
  return (
    <>
      <ul className="home-grid" aria-label="Projects">
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            kept={kept}
            onMove={
              targetsOf(session, project).length > 0
                ? (opener) => setMoving({ project, opener, targets: targetsOf(session, project) })
                : undefined
            }
            onRemove={
              roleOn(session, project.id) === 'admin' ? (opener) => setRemoving({ project, opener }) : undefined
            }
          />
        ))}
      </ul>
      {moving && <MoveProject moving={moving} onClose={() => setMoving(undefined)} />}
      {removing && <RemoveProject removing={removing} onClose={() => setRemoving(undefined)} />}
    </>
  );
}

interface Props {
  projects: readonly Project[];
  /** Add project, for who may; it moves into the middle while there is no project. */
  add?: ReactNode;
  /** What to say while there is no project at all. */
  empty: string;
  /** Under the bar instead of any card, while there is nothing to list: opening, or no answer. */
  instead?: ReactNode;
}

interface NoneShownProps {
  wanted: string;
  filter: Filter;
  onClear: () => void;
}

/** There are projects, and none under this search or chip. */
function NoneShown({ wanted, filter, onClear }: NoneShownProps) {
  return (
    <Message
      art="nomatch"
      title="Nothing matches"
      actions={
        <button type="button" className="btn ghost" onClick={onClear}>
          {wanted ? 'Clear the search' : 'Show all'}
        </button>
      }
    >
      <p>{wanted ? `No project matches “${wanted}”.` : (filters.find((f) => f.key === filter)?.none ?? '')}</p>
    </Message>
  );
}

export function ProjectGrid({ projects, add, empty, instead }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const wanted = query.trim().toLocaleLowerCase();
  const shown = projects.filter((p) => under(filter, p) && p.name.toLocaleLowerCase().includes(wanted));
  const none = projects.length === 0;
  const listed = instead === undefined;
  return (
    <section className="home-section" aria-labelledby="projects-title">
      <HomeBar
        projects={projects}
        query={query}
        filter={filter}
        onQuery={setQuery}
        onFilter={setFilter}
        action={none && listed ? null : add}
      />
      {listed && (
        <p className="sr-only" role="status">
          {counted(shown.length, 'project')} shown
        </p>
      )}
      {instead}
      {listed && none && <Message art="empty" title={empty} actions={add} />}
      {!none && shown.length === 0 && (
        <NoneShown wanted={query.trim()} filter={filter} onClear={() => (wanted ? setQuery('') : setFilter('all'))} />
      )}
      {shown.length > 0 && <Cards projects={shown} />}
    </section>
  );
}
