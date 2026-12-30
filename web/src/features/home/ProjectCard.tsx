/* One project on Home: a picture, its name, one status line and the progress bar. The version and
   date show on hover and keyboard focus, and are in the card's menu for touch. */
import { preloadWorkbench } from '../../app/workbench.js';
import { useQueryClient } from '@tanstack/react-query';
import { filesQuery } from '../design/data.js';
import { Link } from 'react-router-dom';
import { knownFailures } from '../design/coverageSummary.js';
import { Thumbnail } from './ScreenshotShot.js';
import { useState } from 'react';
import { useLive, useOnScreen } from '../design/onScreen.js';
import type { Kept } from '../design/kept.js';
import { CardMenu, type CardAction } from './CardMenu.js';
import { DesignShot, type CardHead } from './DesignShot.js';
import { isExample, type Project } from './projectGroups.js';
import { ScreenshotShot } from './ScreenshotShot.js';
import { statusLine, tallyOf, type Tally } from './tally.js';
import { when } from './when.js';

const at = (iso: string) => when.format(new Date(iso));

function metaOf({ kind, latest, createdAt }: Project, answer: CardHead | undefined): string {
  if (kind === 'design') return answer ? `Design ${answer.label} · ${at(answer.createdAt)}` : 'Design';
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
  position: number;
  total: number;
  project: Project;
  kept: Kept;
  onMove?: CardAction;
  onRemove?: CardAction;
}

function Shot({
  project,
  seen,
  kept,
  onHead,
}: {
  project: Project;
  seen: boolean;
  kept: Kept;
  onHead: (head: CardHead) => void;
}) {
  const live = useLive(seen && project.kind === 'design', kept, project.id);
  if (live) return <DesignShot project={project.id} listed={project.head?.version} onHead={onHead} />;
  return (
    <div className="home-shot">
      {isBare(project) && <span className="home-noshot">No revision yet</span>}
      {seen &&
        project.kind !== 'design' &&
        project.latest &&
        (project.thumbnail ? (
          <Thumbnail url={project.thumbnail} />
        ) : (
          <ScreenshotShot project={project.id} revision={project.latest.id} />
        ))}
    </div>
  );
}

function cardStatus(project: Project, tally: Tally | undefined, head: CardHead | undefined) {
  if (isBare(project) && !tally) return null;
  const status = statusLine(tally, project.kind === 'design' ? head?.broken : 0);
  return status ? <div>{status}</div> : null;
}

/** Before the first revision the picture's place says so, and nothing is counted. */
const isBare = (project: Project) => project.kind !== 'design' && !project.latest;

export function ProjectCard({ project, kept, onMove, onRemove, position, total }: Props) {
  const client = useQueryClient();
  const menu = !!(onMove || onRemove);
  const design = project.kind === 'design';
  const { ref, seen } = useOnScreen(document, false, design ? 'visible' : 'near');
  const [fallback, setHead] = useState<CardHead>();
  const head = project.head ? { ...project.head, broken: knownFailures(project.head.version) } : fallback;
  const tally = tallyOf(project);
  const meta = metaOf(project, head);
  return (
    <div
      role="listitem"
      aria-posinset={position}
      aria-setsize={total}
      className={`home-card${menu ? ' has-menu' : ''}`}
      ref={ref}
    >
      <Shot project={project} seen={seen} kept={kept} onHead={setHead} />
      <div className="home-meta">{meta}</div>
      <div className="home-name">
        {/* The name's link covers the card. */}
        <Link
          className="home-link hp-open"
          onClick={() => {
            if (design && head) void client.prefetchQuery(filesQuery(project.id, head.version, false));
          }}
          onPointerEnter={() => preloadWorkbench(design)}
          onFocus={() => preloadWorkbench(design)}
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
        {cardStatus(project, tally, head)}
        {tally && <Bar tally={tally} />}
      </div>

      {menu && <CardMenu id={project.id} name={project.name} onMove={onMove} onRemove={onRemove} />}
    </div>
  );
}
