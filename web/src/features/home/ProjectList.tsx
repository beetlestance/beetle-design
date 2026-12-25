import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { DesignMeta, DesignStatus, DesignThumbs, useDesignRow } from '../design/DesignRow.js';
import { keptAway, useKept, type Kept } from '../design/kept.js';
import type { Project } from './projectGroups.js';
import { roleOn, useAccount } from '../../app/account.js';
import { RemoveProject, type Removing } from './RemoveProject.js';
import { Thumbs } from './Thumbs.js';
import { when } from './when.js';

type Latest = NonNullable<Project['latest']>;

/** A segment of the progress bar, sized by its count; none when the count is 0. */
const segment = (kind: string, n: number) => (n > 0 ? <span className={`pb-${kind}`} style={{ flexGrow: n }} /> : null);

/** The review against the latest revision: each status's cases and open comments, a bar, and the rest
    of the revision's cases as not reviewed. Counts come from the installation, never guessed. */
function Progress({ latest }: { latest: Latest }) {
  const cases = latest.summary.cases;
  const { approved, changes, fixed, openComments } = latest.review;
  const none = Math.max(0, cases - approved - changes - fixed);
  return (
    <div className="hp-status">
      <div
        className="pb"
        role="img"
        aria-label={`${approved} approved, ${changes} changes requested, ${fixed} fixed, ${none} not reviewed of ${cases}`}
      >
        {segment('approved', approved)}
        {segment('changes', changes)}
        {segment('fixed', fixed)}
        {segment('none', none)}
      </div>
      <div className="hp-nums">
        <span>
          <b>{approved.toLocaleString()}</b> approved
        </span>
        <span>
          <b>{changes.toLocaleString()}</b> changes
        </span>
        {fixed > 0 && (
          <span>
            <b>{fixed.toLocaleString()}</b> fixed
          </span>
        )}
        <span>
          <b>{openComments.toLocaleString()}</b> open {openComments === 1 ? 'comment' : 'comments'}
        </span>
        <span>
          <b>{none.toLocaleString()}</b> of {cases.toLocaleString()} not reviewed
        </span>
      </div>
    </div>
  );
}

function Meta({ project }: { project: Project }) {
  const at = project.latest?.createdAt ?? project.createdAt;
  return (
    <div className="hp-meta">
      {project.latest ? `Revision ${project.latest.label} · imported ` : 'Created '}
      <time dateTime={at}>{when.format(new Date(at))}</time>
    </div>
  );
}

function Summary({ project, wanted }: { project: Project; wanted: boolean }) {
  // A row not yet near the screen has read nothing, and says nothing rather than "0 claimed".
  if (project.kind === 'design') return wanted ? <DesignStatus project={project.id} /> : <div className="hp-status" />;
  return project.latest ? <Progress latest={project.latest} /> : <div className="hp-status quiet">No revision yet</div>;
}

interface RowProps {
  project: Project;
  kept: Kept;
  onRemove?: (opener: HTMLElement) => void;
}

function Row({ project, kept, onRemove }: RowProps) {
  const design = project.kind === 'design';
  const { ref, wanted, live } = useDesignRow(project.id, kept, design);
  return (
    <li className="hp-row" ref={ref}>
      {design ? (
        <DesignThumbs project={project.id} wanted={wanted} live={live} />
      ) : (
        <Thumbs project={project.id} revision={project.latest?.id} />
      )}
      <div className="hp-body">
        {/* The name's link covers the row, as the reference's whole row opens the project. */}
        <Link
          className="hp-name hp-open"
          to={`/projects/${encodeURIComponent(project.id)}/${design ? 'design' : 'review'}`}
        >
          {project.name}
        </Link>
        {design && <span className="dz-badge is-ok dz-kind">Design · live</span>}
        {design ? <DesignMeta project={project.id} revision={project.latest?.label} /> : <Meta project={project} />}
      </div>
      <Summary project={project} wanted={wanted} />
      <div className="hp-end">
        {onRemove && (
          <button
            type="button"
            className="btn ghost hp-remove"
            aria-label={`Remove ${project.name}`}
            onClick={(event) => onRemove(event.currentTarget)}
          >
            Remove
          </button>
        )}
        <span className="hp-go" aria-hidden="true">
          <Icon name="next" />
        </span>
      </div>
    </li>
  );
}

/** Project rows, most recent activity first, and the Remove dialog. `heading` takes focus when a
    removal leaves no row to return to. */
export function ProjectRows({ projects, heading }: { projects: readonly Project[]; heading: string }) {
  const session = useAccount().data;
  const [removing, setRemoving] = useState<Removing>();
  // A design row is three frames: far fewer rows are kept than the Matrix keeps cells.
  const kept = useKept(Math.ceil(keptAway() / 9));
  return (
    <>
      <ul className="hp-list">
        {projects.map((project) => (
          <Row
            key={project.id}
            project={project}
            kept={kept}
            {...(roleOn(session, project.id) === 'admin' && {
              onRemove: (opener: HTMLElement) => setRemoving({ project, opener, heading }),
            })}
          />
        ))}
      </ul>
      {removing && <RemoveProject removing={removing} onClose={() => setRemoving(undefined)} />}
    </>
  );
}

/** Projects, most recent activity first, each with a strip of thumbnails from its latest revision,
    its review progress, and Remove, which asks first, for an Admin of the project. The count
    is of these projects only: Examples are counted in their own section. */
export function ProjectList({ projects }: { projects: readonly Project[] }) {
  return (
    <section className="home-section" aria-labelledby="projects-title">
      <div className="home-head">
        <h2 id="projects-title" tabIndex={-1}>
          Projects
        </h2>
        <span className="quiet">{projects.length} on this installation</span>
      </div>
      <ProjectRows projects={projects} heading="projects-title" />
    </section>
  );
}
