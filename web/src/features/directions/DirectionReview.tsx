/* A direction in Review: the design's Review, given the direction's files, comments and locks, with
   "Use this direction" where a design has its decisions. A used or closed one is read only. */
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { signInCode, useProjectRole, type ProjectRole } from '../../app/account.js';
import { ApiError } from '../../app/api.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { HoverLabel } from '../../components/HoverLabel.js';
import { ReadOnly } from '../../components/ReadOnly.js';
import { SignIn } from '../../components/SignIn.js';
import { useDelayed } from '../../components/useDelayed.js';
import { useDesign, useDesignFiles } from '../design/data.js';
import { useJustUpdated } from '../design/useJustUpdated.js';
import type { MoreItem } from '../design/DesignMore.js';
import { DesignReview } from '../design/DesignReview.js';
import { Problems } from '../design/DesignScreen.js';
import type { ParsedDesign, Design } from '../design/model.js';
import { useCoverage } from '../design/useCoverage.js';
import { carried, directionsPath, screenPath } from '../design/view.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useDirection, useDirectionFiles, useDirections, useDirectionWrites, type Direction } from './data.js';
import { changedStates, directionAnswer, nextName, screenList } from './model.js';
import { UseDialog, type Asked } from './UseDialog.js';
import type { DesignResponse } from '@beetle-design/contracts';

/** What the direction's Review is made of, as each part arrives. */
function useParts(project: string, id: string) {
  const design = useDesign(project);
  const one = useDirection(project, id);
  const direction = one.data?.direction;
  const files = useDirectionFiles(project, id, direction?.head.id);
  const started = useDesignFiles(project, direction?.from.id);
  return {
    design,
    one,
    files,
    direction,
    ...parsedOf(files.data?.parsed),
    start: started.data?.parsed.ok ? started.data.parsed.design : undefined,
    updated: useJustUpdated(direction?.head.id),
  };
}

const parsedOf = (parsed: ParsedDesign | undefined) => ({
  drawn: parsed?.ok ? parsed.design : undefined,
  problems: parsed?.ok === false ? parsed.problems : undefined,
});

/** The workspace once the design and the direction have answered; its design may still be on its way. */
function baseOf(project: string, parts: ReturnType<typeof useParts>) {
  const { direction, one, files, start, updated, problems, drawn } = parts;
  const today = parts.design.data;
  if (!today || !direction) return undefined;
  const answer = directionAnswer(today, direction, one.data?.people);
  return {
    project,
    answer,
    version: answer.head,
    older: direction.state !== 'open',
    direction,
    design: drawn,
    start,
    updated,
    problems,
    failed: files.isError && !files.data,
  };
}

interface ActionsProps {
  project: string;
  answer: DesignResponse;
  direction: Direction;
  design: Design;
  screen: string;
}

/** Closing and using it: the dialogs, the loop's buttons and the narrow menu's entry. */
function useActions({ project, answer, direction, design, screen }: ActionsProps) {
  const role = useProjectRole();
  const may = role === 'admin' && direction.state === 'open';
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [asked, setAsked] = useState<Asked>();
  const [closing, setClosing] = useState<Element | null>(null);
  const { close } = useDirectionWrites(project);
  const all = useDirections(project, asked !== undefined).data?.directions ?? [];
  const askClose = () => setClosing(document.activeElement);
  const use = (from: Element) => setAsked({ direction, head: design.versionId, from });
  const buttons = <Buttons role={role} open={direction.state === 'open'} onClose={askClose} onUse={use} />;
  const dialogs = (
    <>
      {closing && (
        <ConfirmDialog
          title={`Close “${direction.name}”?`}
          confirm="Close direction"
          busyLabel="Closing…"
          busy={close.isPending}
          problem={close.error?.message}
          onCancel={() => setClosing(null)}
          onConfirm={() => close.mutate(direction.id, { onSuccess: () => setClosing(null) })}
          returnFocus={() => (closing instanceof HTMLElement && closing.isConnected ? closing : null)}
        >
          <p>It stops being offered and can only be read. A closed direction is not reopened.</p>
        </ConfirmDialog>
      )}
      {asked && (
        <UseDialog
          project={project}
          asked={asked}
          others={all.filter((d) => d.state === 'open' && d.id !== direction.id)}
          next={nextName(answer.versions)}
          onClose={() => setAsked(undefined)}
          onUsed={() =>
            void navigate(screenPath(project, screen) + carried(params, { version: undefined, direction: undefined }))
          }
        />
      )}
    </>
  );
  const more: MoreItem[] | undefined = may ? [{ label: 'Close direction', onClick: askClose }] : undefined;
  return { buttons, dialogs, more };
}

/** In the loop, in place of the decisions: what may be done with the direction. */
function Buttons(props: {
  role: ProjectRole | undefined;
  open: boolean;
  onClose: () => void;
  onUse: (from: Element) => void;
}) {
  const { role, open, onClose, onUse } = props;
  if (role === 'viewer')
    return (
      <>
        <span className="vsep" aria-hidden="true" />
        <ReadOnly />
      </>
    );
  if (!open) return null;
  return (
    <>
      <span className="vsep" aria-hidden="true" />
      {role === 'admin' ? (
        <>
          <button type="button" className="btn ghost dr-close" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn dr-use" onClick={(event) => onUse(event.currentTarget)}>
            Use this direction
          </button>
        </>
      ) : (
        <span className="dr-admins">Admins choose</span>
      )}
    </>
  );
}

function Review({ workspace, answer }: { workspace: ReadyWorkspace; answer: DesignResponse }) {
  const { screen = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { project, design, start } = workspace;
  const direction = workspace.direction as Direction;
  const actions = useActions({ project, answer, direction, design, screen });
  const changed = useMemo(
    () => (start ? changedStates(start, design, screen) : new Set<string>()),
    [start, design, screen],
  );
  const screens = {
    current: screen,
    list: screenList(design, []).map((s) => ({
      ...s,
      absent: direction.differs.includes(s.id) ? 'differs' : 'no change',
    })),
    onPick: (to: string) => void navigate(screenPath(project, to) + carried(params)),
  };
  return (
    <>
      <DesignReview
        workspace={workspace}
        direction={{ top: { screens, more: actions.more }, actions: actions.buttons, changed }}
      />
      {actions.dialogs}
    </>
  );
}

function Missing({ project, code }: { project: string; code: string }) {
  return (
    <Chrome>
      <main className="page">
        <h1>{code === 'project_not_found' ? 'No design here' : 'No such direction'}</h1>
        <p className="lead">
          {code === 'project_not_found' ? 'There is no such design.' : 'It may have been removed.'}
        </p>
        <Link to={code === 'project_not_found' ? '/' : directionsPath(project)}>
          {code === 'project_not_found' ? 'Back to Home' : 'Back to Directions'}
        </Link>
      </main>
    </Chrome>
  );
}

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'unreachable');

type Parts = ReturnType<typeof useParts>;

/** Asks again for what failed. */
function Failing({ code, error, parts }: { code: string; error: Error; parts: Parts }) {
  const again = () => void Promise.all([parts.one.refetch(), parts.files.refetch()]);
  return (
    <Banner
      tone="fail"
      action={
        <button type="button" className="btn ghost" onClick={again}>
          Retry
        </button>
      }
    >
      {code === 'unreachable' ? 'Beetle Design is not answering' : error.message}
    </Banner>
  );
}

/** Nothing to draw: still on its way, or files that are not valid. */
function Waiting({ workspace, waiting }: { workspace: ReadyWorkspace | undefined; waiting: boolean }) {
  const slow = useDelayed(waiting);
  return (
    <Chrome>
      <main className="page">
        {workspace?.problems ? (
          <Problems workspace={workspace} />
        ) : (
          slow && (
            <p className="quiet" role="status">
              Opening the direction
            </p>
          )
        )}
      </main>
    </Chrome>
  );
}

function Loaded({ project, parts }: { project: string; parts: Parts }) {
  const coverage = useCoverage(parts.drawn);
  const base = baseOf(project, parts);
  const today = parts.design.data;
  if (!base?.design || !today)
    return <Waiting workspace={base && ({ ...base, coverage } as ReadyWorkspace)} waiting={!base?.problems} />;
  return (
    <div className="rv dz is-direction">
      <Review workspace={{ ...base, design: base.design, coverage }} answer={today} />
      {coverage.runner}
    </div>
  );
}

export function DirectionReview({ project, id }: { project: string; id: string }) {
  const parts = useParts(project, id);
  const error = parts.one.error ?? parts.design.error ?? parts.files.error;
  const signIn = signInCode(error);
  if (signIn)
    return (
      <Chrome>
        <main className="page">
          <SignIn link ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  const code = error ? codeOf(error) : undefined;
  if (code === 'direction_not_found' || code === 'project_not_found') return <Missing {...{ project, code }} />;
  return (
    <>
      <Loaded project={project} parts={parts} />
      <HoverLabel />
      {code !== undefined && <Failing code={code} error={error as Error} parts={parts} />}
    </>
  );
}
