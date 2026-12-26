/* One project on Home: a picture, its name, one status line and the progress bar. The version and
   date show on hover and keyboard focus, and are in the card's menu for touch. */
import { Link } from 'react-router-dom';
import { versionLabel } from '../design/versions.js';
import type { Kept } from '../design/kept.js';
import { CardMenu, type CardAction } from './CardMenu.js';
import { useDesignShot } from './DesignShot.js';
import { isExample, type Project } from './projectGroups.js';
import { ScreenshotShot } from './ScreenshotShot.js';
import { statusLine, tallyOf, type Tally } from './tally.js';
import { when } from './when.js';

const at = (iso: string) => when.format(new Date(iso));

function metaOf({ kind, latest, createdAt }: Project, answer: ReturnType<typeof useDesignShot>['answer']): string {
  if (kind === 'design')
    return answer ? `Design ${versionLabel(answer.versions, answer.head)} · ${at(answer.head.createdAt)}` : 'Design';
  return latest ? `Implementation v${latest.number} · ${at(latest.createdAt)}` : `Created ${at(createdAt)}`;
}

/** A segment of the progress bar, sized by its count; none when the count is 0. */
const segment = (kind: string, n: number) => (n > 0 ? <span className={`pb-${kind}`} style={{ flexGrow: n }} /> : null);

function Bar({ tally }: { tally: Tally }) {
  const { approved, changes, fixed, none, total } = tally;
  return (
    <div
      className="pb"
      role="img"
      aria-label={`${approved} approved, ${changes} changes requested, ${fixed} fixed, ${none} not decided of ${total}`}
    >
      {segment('approved', approved)}
      {segment('changes', changes)}
      {segment('fixed', fixed)}
      {segment('none', none)}
    </div>
  );
}

interface Props {
  project: Project;
  kept: Kept;
  onMove?: CardAction;
  onRemove?: CardAction;
}

/** The card's picture: a design's screen, else the newest revision's, else that there is none. */
function Shot({ project, shot }: { project: Project; shot: ReturnType<typeof useDesignShot> }) {
  return (
    <div className="home-shot" ref={shot.widthRef}>
      {project.kind === 'design' && shot.picture}
      {isBare(project) && <span className="home-noshot">No revision yet</span>}
      {project.kind !== 'design' && !isBare(project) && (
        <ScreenshotShot project={project.id} revision={project.latest?.id} />
      )}
    </div>
  );
}

/** Before the first revision the picture's place says so, and nothing is counted. */
const isBare = (project: Project) => project.kind !== 'design' && !project.latest;

export function ProjectCard({ project, kept, onMove, onRemove }: Props) {
  const menu = !!(onMove || onRemove);
  const design = project.kind === 'design';
  const shot = useDesignShot(project.id, kept, design);
  const tally = tallyOf(project);
  const meta = metaOf(project, shot.answer);
  return (
    <li className={`home-card${menu ? ' has-menu' : ''}`} ref={shot.seenRef}>
      <Shot project={project} shot={shot} />
      <div className="home-meta">{meta}</div>
      <div className="home-name">
        {/* The name's link covers the card. */}
        <Link
          className="home-link hp-open"
          to={`/projects/${encodeURIComponent(project.id)}/${design ? 'design' : 'review'}`}
        >
          {project.name}
        </Link>
        {design && (
          <span className="home-live" data-tip="The design is live">
            <span className="sr-only">Design live</span>
          </span>
        )}
        {isExample(project) && <span className="dz-badge">Example</span>}
      </div>
      <div className="home-status">
        {!(isBare(project) && !tally) && <div>{statusLine(tally, shot.broken)}</div>}
        {tally && <Bar tally={tally} />}
      </div>
      {shot.runner}
      {menu && <CardMenu name={project.name} meta={meta} onMove={onMove} onRemove={onRemove} />}
    </li>
  );
}
