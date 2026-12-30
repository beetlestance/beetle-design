/* Checks of the screenshots: one list of what the uploaded scans found and what is missing against
   what the bundle claims. */
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Message } from '../../../components/Message.js';
import { BreakRun } from '../../checks/BreakRun.js';
import { ChecksView, type Former } from '../../checks/ChecksView.js';
import { LineFold, type Line } from '../../checks/LineFold.js';
import { counted, type ScreenRef } from '../../checks/problems.js';
import { useSides } from '../../sides/context.js';
import type { Group } from '../../sides/pairing.js';
import { Guide, useScreenGuide } from '../Guide.js';
import type { ReviewModel } from '../model.js';
import { reviewSearch, screenKeys, useScreen } from '../ScreenTabs.js';
import { ScreenTop } from '../ScreenTop.js';
import { useScreenGroups } from '../screens.js';
import { coverageOf } from './coverage.js';
import { screensOf, shotProblems, unscannedOf, type ShotProblem } from './problems.js';
import { showShot } from './showShot.js';

/** Missing shots are problems, and unscanned ones a line and each screen's mark. */
const ELSEWHERE = new Set(['missing', 'unscanned']);

/** The query without what Checks alone reads, for a link into Review. */
function forReview(params: URLSearchParams): URLSearchParams {
  const kept = new URLSearchParams(params);
  for (const own of ['of', 'problem', 'show', 'cell', 'sorted']) kept.delete(own);
  return kept;
}

const unscannedIn = (model: ReviewModel, screens: Group[]) =>
  screens.reduce((n, s) => n + unscannedOf(model, s).length, 0);

/** The screen chosen, while a state of it is not scanned. */
function useUnscannedScreen(model: ReviewModel, screens: Group[]) {
  const of = useSearchParams()[0].get('of');
  return screens.find((s) => s.id === of && unscannedOf(model, s).length > 0);
}

/** The heading where nothing was found but not everything was scanned: never "No problems". */
const unreadIn = (model: ReviewModel, screens: Group[]) => (screen: ScreenRef | undefined) => {
  const [here, all] = [screens.filter((s) => !screen || s.id === screen.id), screen ? ` on ${screen.title}` : ''];
  const unscanned = unscannedIn(model, here);
  if (unscanned === 0) return undefined;
  const scanned = here.reduce((n, s) => n + s.units.filter((u) => u.item).length, 0) - unscanned;
  if (scanned === 0) return `Not scanned${all}`;
  return `No problems in ${counted(scanned, 'scanned state')}${all}`;
};

/** Over the list on such a screen: how much was not scanned, and what that means. */
function Unscanned({ model, screens }: { model: ReviewModel; screens: Group[] }) {
  const screen = useUnscannedScreen(model, screens);
  if (!screen) return null;
  const shots = unscannedOf(model, screen).reduce(
    (n, u) => n + model.shotsOf(u.item?.id ?? '').filter((s) => !model.scanned(s.id)).length,
    0,
  );
  return (
    <div className="ck-note ck-missed ck-unscanned">
      <span className="ck-sev" aria-hidden="true" />
      {`${unscannedIn(model, screens).toLocaleString()} not scanned`}
      <p>
        {shots === 1
          ? 'This screenshot was not scanned, so it may still have problems.'
          : 'These screenshots were not scanned, so they may still have problems.'}
      </p>
      <div>Scans come with the screenshots.</div>
    </div>
  );
}

function Folds({ model, screens }: { model: ReviewModel; screens: Group[] }) {
  const params = forReview(useSearchParams()[0]);
  const sides = useSides();
  const units = screens.flatMap((s) => s.units);
  const nameOf = (caseId: string) => units.find((u) => u.item?.id === caseId)?.name ?? caseId;
  const to = (caseId: string, shot?: string) => reviewSearch(params, { case: caseId, shot });
  const lines = (list: typeof units, detail: (key: string) => string): Line[] =>
    list.map((u) => ({ key: u.key, title: u.name, detail: detail(u.key), to: to(u.item?.id ?? u.key) }));
  // Said above the list instead, on a screen it is true of.
  const unscanned = useUnscannedScreen(model, screens) ? 0 : unscannedIn(model, screens);
  return (
    <>
      {unscanned > 0 && (
        <p className="ck-note">
          {`${counted(unscanned, 'state was', 'states were')} not scanned. Scans come with the screenshots you upload.`}
        </p>
      )}
      {coverageOf(model)
        .filter((g) => !ELSEWHERE.has(g.id))
        .map((g) => (
          <LineFold
            key={g.id}
            title={g.title}
            lines={g.entries.map((e) => ({
              key: e.key,
              title: nameOf(e.caseId),
              detail: e.detail,
              to: to(e.caseId, e.shot),
            }))}
          />
        ))}
      <LineFold
        title="No screenshot"
        lines={lines(
          units.filter((u) => !u.item),
          () => 'No screenshot of this state was uploaded.',
        )}
      />
      <LineFold
        title="Not in the design"
        lines={lines(
          sides.pairing ? units.filter((u) => u.item && u.ref === undefined) : [],
          (key) => `No state of the design is named “${key}”.`,
        )}
      />
    </>
  );
}

const screenWith = (screens: Group[], row: string | undefined) =>
  screens.find((s) => s.units.some((u) => u.key === row))?.id;

function problemWith(problems: ShotProblem[], model: ReviewModel, key: string | null) {
  const at = key === null ? undefined : model.findingByKey(key);
  return problems.find((p) => p.source === 'finding' && p.found.some((f) => f.finding === at));
}

/** Links to Findings, Coverage and the former table's cells land on their screen or problem. */
function formerOf(screens: Group[], problems: ShotProblem[], model: ReviewModel, waiting: boolean): Former {
  return (params) => {
    const finding = params.get('finding');
    const cell = params.get('cell');
    if (waiting || (params.get('view') === 'checks' && finding === null && cell === null)) return undefined;
    const has = problemWith(problems, model, finding);
    const of = has?.screen ?? screenWith(screens, cell?.split('~')[0]);
    return { view: 'checks', finding: undefined, cell: undefined, ...(of ? { of } : {}), problem: has?.key };
  };
}

function Nothing({ model }: { model: ReviewModel }) {
  const { scannedCount, shotCount } = model;
  return (
    <Message art="empty" title={scannedCount === 0 ? 'Not scanned' : 'Nothing found'}>
      {scannedCount === 0 ? (
        <p>These screenshots were not scanned, so they may still have problems.</p>
      ) : (
        <>
          <p>The scan found nothing in these screenshots.</p>
          <p>{`${scannedCount.toLocaleString()} of ${counted(shotCount, 'screenshot')} scanned.`}</p>
        </>
      )}
    </Message>
  );
}

/** A screen chosen with no problem; one not all scanned opens its first such state in Review. */
function OneScreen(props: { screen: ScreenRef; model: ReviewModel; group: Group | undefined }) {
  const { screen, model, group } = props;
  const params = forReview(useSearchParams()[0]);
  const unscanned = group ? unscannedOf(model, group) : [];
  const [first] = unscanned;
  const only = unscanned.length === 1 ? first?.name : undefined;
  if (!screen.note) return <Message art="empty" title="Nothing found on this screen" />;
  return (
    <Message
      small
      title={`${only ?? screen.title} was not ${only ? '' : 'all '}scanned`}
      actions={
        first?.item && (
          <Link className="btn" to={reviewSearch(params, { case: first.item.id })}>
            Open in Review
          </Link>
        )
      }
    >
      <p>It may still have problems.</p>
    </Message>
  );
}

export function ChecksScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [, go] = useScreen();
  const [params] = useSearchParams();
  const { pending } = useSides();
  const { guide, open } = useScreenGuide(screenKeys('checks', go));
  const screens = useScreenGroups(model);
  const problems = useMemo(() => shotProblems(model, screens), [model, screens]);
  const at = { model, params: forReview(params) };
  const guiding = guide.step !== undefined;
  const units = screens.reduce((n, s) => n + s.units.length, 0);
  return (
    <div className="rv" data-guide={guide.part}>
      <ScreenTop project={project} model={model} guiding={guiding} onGuide={open} />
      <main id="review-main" className="ck" aria-label="Checks" inert={guiding}>
        <h1 className="sr-only">{`${model.project.name}: Checks`}</h1>
        <ChecksView
          screens={screensOf(model, screens)}
          problems={problems}
          states={units}
          unread={unreadIn(model, screens)}
          run={
            <BreakRun
              line="Needs a live design"
              button={`Break all ${counted(screens.length, 'screen')}`}
              onPress={undefined}
            />
          }
          notes={<Unscanned model={model} screens={screens} />}
          foot={<Folds model={model} screens={screens} />}
          nothing={<Nothing model={model} />}
          onScreen={(screen) => (
            <OneScreen screen={screen} model={model} group={screens.find((s) => s.id === screen.id)} />
          )}
          show={(problem, place) => showShot(at, problem, place)}
          former={formerOf(screens, problems, model, pending)}
        />
      </main>
      <Guide guide={guide} screen="checks" />
    </div>
  );
}
