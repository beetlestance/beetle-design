/* Trying content in Review's Checks panel: a section under the checks, and, with a value on the
   page, the field's sizes to go between, what goes wrong and where. */
import { Fragment, useEffect, useMemo, useRef, type RefObject, type ReactNode } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { Segment, type Choice } from '../../../components/Segment.js';
import { useReadOnly } from '../../../app/account.js';
import { thisBrowser } from '../../../app/browser.js';
import type { Design, ScreenDef } from '../model.js';
import type { Change } from '../view.js';
import { elementNames, limitText, whenOf, worstOf, type Break, type Stage } from './breaks.js';
import { fieldsOf } from './fields.js';
import { linkTo, shownOf, type Shown, type Tried } from './link.js';
import { Sort, SortedAs } from './SortChoice.js';
import { ANSWERS, nextAfter, saidOf, sortedAs, useLeft, type Sorting } from './sorting.js';
import { textOf } from './values.js';
import { isGoing, Progress, runText, TryButton, Unknown, widthsOf } from './words.js';

interface At {
  project: string;
  design: Design;
  screen: ScreenDef;
  skin: string;
  change: (next: Change) => void;
  /** Says what was done, for a screen reader. */
  say: (text: string) => void;
  /** Set when an answer opens the next break: what opens takes the focus the answer had. */
  moving: RefObject<boolean>;
}

const shortLabel = ({ value, size, rule }: Stage) =>
  `${size ?? value.label} ${rule === 'touches-neighbour' ? 'touches' : 'breaks'}`;

/** The largest size with nothing wrong, then each size something goes wrong from. */
function Sizes({ at, found, shown }: { at: At; found: Break; shown: Shown }) {
  const { screen, change } = at;
  const fine = found.stages.find((s) => s.fits !== undefined);
  // One kind of text may break at a size where the other still fits.
  const allFit =
    fine?.fits !== undefined && !found.stages.some((s) => s.size !== undefined && s.size <= (fine.fits ?? 0));
  const choices: Choice[] = found.stages.map((stage) => ({
    key: stage.key,
    label: shortLabel(stage),
    title: `${whenOf(stage)}: ${stage.message}`,
    pressed: !shown.fits && stage === shown.stage,
    onPick: () => change(linkTo(screen, stage)),
  }));
  if (fine && allFit)
    choices.unshift({
      key: 'fits',
      label: `${fine.fits} fits`,
      title: 'The largest size with nothing wrong',
      pressed: shown.fits,
      onPick: () => change(linkTo(screen, fine, fine.fits)),
    });
  return <Segment label="Value on the page" tray choices={choices} />;
}

function Details({ tried, stage, fits }: { tried: Tried; stage: Stage; fits: boolean }) {
  const { broken, changed, touches, message, found } = stage;
  const rows: [string, string][] = [
    ['Value', textOf(tried.field, tried.fixture)],
    [fits ? 'After it' : 'Problem', `${message.replace(/\.$/, ':')} ${found}`],
    ['Breaks at', widthsOf(stage)],
    ['Changed', elementNames(changed ? [changed] : [])],
    ['Broken', elementNames(broken)],
    ['Touches', elementNames(touches)],
    ['Limit', limitText(tried.field) ?? ''],
  ];
  return (
    <dl className="dz-where">
      {rows
        .filter(([, what]) => what !== '')
        .map(([name, what]) => (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd>{what}</dd>
          </Fragment>
        ))}
    </dl>
  );
}

/** The question under a break, for those who may answer it; then the next break is shown. */
function Ask({ at, stage, tried }: { at: At; stage: Stage; tried: Tried }) {
  const { breaks, sorting } = useLeft(at.project, at.design, at.screen);
  const go = (entry: Sorting['entries'][number], stayed: boolean) => {
    at.say(`${entry.field}, ${whenOf(stage).toLowerCase()}: ${ANSWERS[entry.choice]}.`);
    // Whoever has gone on to something else meanwhile stays there.
    if (!stayed) return;
    at.moving.current = true;
    const next = nextAfter(stage, breaks, at.screen.id, { ...sorting, entries: [...sorting.entries, entry] });
    at.change(next ? linkTo(at.screen, next) : { try: undefined });
  };
  return (
    <Sort
      // Another break starts without an answer.
      key={`${stage.field.name} ${stage.key}`}
      {...at}
      stage={stage}
      value={textOf(tried.field, tried.fixture)}
      onSorted={go}
    />
  );
}

/** The sizes of the field on the page; a link may name one that is sorted, between those that are not. */
function Body({ at, found, shown, tried }: { at: At; found: Break; shown: Shown; tried: Tried }) {
  const readOnly = useReadOnly();
  const { stage, fits } = shown;
  return (
    <div className="dz-trybody">
      <Sizes at={at} found={found} shown={shown} />
      {stage && <Details tried={tried} stage={stage} fits={fits} />}
      {stage && !fits && !readOnly && <Ask at={at} stage={stage} tried={tried} />}
    </div>
  );
}

function Item(props: { at: At; found: Break; shown: Shown | undefined; tried: Tried | undefined }) {
  const { at, found, shown, tried } = props;
  const selected = shown?.found === found;
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  const open = selected ? shown.stage?.key : undefined;
  const { moving } = at;
  useEffect(() => {
    if (open === undefined || !moving.current) return;
    moving.current = false;
    ref.current?.querySelector('button')?.focus();
  }, [open, moving]);
  const worst = worstOf(found);
  const first = found.stages[0] as Stage;
  return (
    <li ref={ref} className={selected ? 'dz-find is-sel' : 'dz-find'}>
      <button
        type="button"
        aria-expanded={selected}
        onClick={() => at.change(selected ? { try: undefined } : linkTo(at.screen, first))}
      >
        <span className={`dz-sev is-${worst}`} aria-hidden="true" />
        <span className="dz-findmsg">
          <span className="sr-only">{worst}: </span>
          {found.field.name}
        </span>
        <span className="dz-findat">
          {found.stages.map((s) => (
            <span key={s.key} className="dz-trywhen">
              {whenOf(s)}: {s.rule === 'touches-neighbour' ? 'touches' : 'breaks'}
            </span>
          ))}
        </span>
      </button>
      {selected && tried && <Body at={at} found={found} shown={shown} tried={tried} />}
    </li>
  );
}

function Breaks({ at, tried }: { at: At; tried?: Tried | undefined }) {
  const { breaks } = useLeft(at.project, at.design, at.screen);
  const shown = shownOf(breaks, tried);
  if (breaks.length === 0) return null;
  return (
    <ul>
      {breaks.map((found) => (
        <Item key={found.field.name} at={at} found={found} shown={shown} tried={tried} />
      ))}
    </ul>
  );
}

function Running({ project, design, screen }: At) {
  const left = useLeft(project, design, screen);
  const { run } = left;
  const fields = useMemo(() => fieldsOf(design, screen).length, [design, screen]);
  if (fields === 0) return <p className="empty-note">This screen shows no content fields.</p>;
  return (
    <div className="dz-tryline">
      <span role="status">{isGoing(run) ? 'Trying content' : runText(left, fields)}</span>
      {run && isGoing(run) && <Progress run={run} />}
      <TryButton design={design} screen={screen} run={run} />
    </div>
  );
}

/** Under the checks: starts a run, and lists what broke. */
export function ContentSection(at: At) {
  const { run, breaks } = useLeft(at.project, at.design, at.screen);
  const title = useRef<HTMLHeadingElement>(null);
  const { moving } = at;
  useEffect(() => {
    if (!moving.current) return;
    moving.current = false;
    title.current?.focus();
  }, [moving]);
  return (
    <section className="dz-findgroup dz-trygroup" aria-label="Content">
      <h3 ref={title} tabIndex={-1}>
        Content {run && !isGoing(run) && <span>{breaks.length}</span>}
      </h3>
      <Running {...at} />
      <Breaks at={at} />
      <Unknown run={run} />
    </section>
  );
}

/** How the value on the page was sorted, or that nothing is known of it. */
function Note({ at, tried, drawn, onUndone }: { at: At; tried: Tried; drawn: Shown; onUndone: () => void }) {
  const { run, sorting } = useLeft(at.project, at.design, at.screen);
  const readOnly = useReadOnly();
  const { stage, fits, found } = drawn;
  const entry = stage && !fits ? sortedAs(stage, at.screen.id, sorting) : undefined;
  const said = entry ?? (found ? undefined : saidOf(tried, at.screen.id, sorting));
  if (said) return <SortedAs project={at.project} entry={said} readOnly={readOnly} onUndone={onUndone} />;
  if (found) return null;
  return (
    <p className="empty-note">
      The page shows {tried.field.name} with {tried.label}.{' '}
      {run ? 'This value was not found to break it.' : 'Try the content to see what it breaks.'}
    </p>
  );
}

/** In place of the checks while a value is on the page. */
export function ContentPanel(props: At & { tried: Tried; drawn: Shown; tabs: ReactNode; onHide: () => void }) {
  const { tried, drawn, tabs, onHide, ...at } = props;
  const { run, breaks } = useLeft(at.project, at.design, at.screen);
  const back = useRef<HTMLButtonElement>(null);
  const undone = () => {
    at.say(`${tried.field.name} is listed again.`);
    back.current?.focus();
  };
  return (
    <section className="rv-comments dz-comments dz-checks" aria-label="Content">
      <div className="thread-head">
        {tabs}
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Hide findings"
          onClick={onHide}
          {...tip('Hide findings (h)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="pn-case">
        <h2>{run ? `Content · ${breaks.length}` : 'Content'}</h2>
        <span className="dz-dim">Tried in {thisBrowser}</span>
      </div>
      <button ref={back} type="button" className="btn ghost dz-tryback" onClick={() => at.change({ try: undefined })}>
        <Icon name="prev" />
        All findings
      </button>
      <Note at={at} tried={tried} drawn={drawn} onUndone={undone} />
      {(!run || isGoing(run)) && <Running {...at} />}
      <div className="dz-findgroup">
        <Breaks at={at} tried={tried} />
      </div>
    </section>
  );
}
