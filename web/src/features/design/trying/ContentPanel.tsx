/* Trying content in Review's Checks panel: a section under the checks, and, with a value on the
   page, the field's sizes to go between, what goes wrong and where. */
import { useEffect, useMemo, useRef } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { Segment, type Choice } from '../../../components/Segment.js';
import type { Design, ScreenDef } from '../model.js';
import type { Change } from '../view.js';
import { elementNames, limitText, whenOf, worstOf, type Break, type Stage } from './breaks.js';
import { fieldsOf } from './fields.js';
import { linkTo, type Shown, type Tried } from './link.js';
import { useRun } from './store.js';
import { isGoing, Progress, runText, TryButton, Unknown, widthsOf } from './words.js';

interface At {
  design: Design;
  screen: ScreenDef;
  change: (next: Change) => void;
}

const shortLabel = ({ value, size, rule }: Stage) =>
  `${size ?? value.label} ${rule === 'touches-neighbour' ? 'touches' : 'breaks'}`;

/** The largest size with nothing wrong, then each size something goes wrong from. */
function Sizes({ at, found, shown }: { at: At; found: Break; shown: Shown }) {
  const { screen, change } = at;
  const fine = found.stages.find((s) => s.fits !== undefined);
  const choices: Choice[] = found.stages.map((stage) => ({
    key: stage.key,
    label: shortLabel(stage),
    title: `${whenOf(stage)}: ${stage.message}`,
    pressed: !shown.fits && stage === shown.stage,
    onPick: () => change(linkTo(screen, stage)),
  }));
  if (fine)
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
  const { list, key, schema } = tried.field;
  const rows = schema.type === 'array';
  const at = list === null ? tried.fixture : undefined;
  const value = rows ? tried.label : textAt(at ?? firstRow(tried.fixture, list as string), key);
  return (
    <dl className="dz-where">
      <dt>Value</dt>
      <dd>{value === '' ? 'nothing' : rows ? value : `“${value}”`}</dd>
      <dt>{fits ? 'After it' : 'Problem'}</dt>
      <dd>
        {message} {found}
      </dd>
      <dt>Breaks at</dt>
      <dd>{widthsOf(stage)}</dd>
      {changed && (
        <>
          <dt>Changed</dt>
          <dd>{elementNames([changed])}</dd>
        </>
      )}
      {broken.length > 0 && (
        <>
          <dt>Broken</dt>
          <dd>{elementNames(broken)}</dd>
        </>
      )}
      {touches.length > 0 && (
        <>
          <dt>Touches</dt>
          <dd>{elementNames(touches)}</dd>
        </>
      )}
      <dt>Limit</dt>
      <dd>{limitText(tried.field) ?? 'It has no size.'}</dd>
    </dl>
  );
}

const inside = (o: unknown, key: string) =>
  key.split('.').reduce<unknown>((at, k) => (at && typeof at === 'object' ? Reflect.get(at, k) : undefined), o);
const firstRow = (fixture: unknown, list: string) => {
  const rows = inside(fixture, list);
  return Array.isArray(rows) ? (rows[0] as unknown) : undefined;
};
const textAt = (o: unknown, key: string) => String(inside(o, key) ?? '');

function Item(props: { at: At; found: Break; shown: Shown | undefined; tried: Tried | undefined }) {
  const { at, found, shown, tried } = props;
  const selected = shown?.found === found;
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);
  const worst = worstOf(found);
  const first = found.stages[0] as Stage;
  return (
    <li ref={ref} className={selected ? 'dz-find is-sel' : 'dz-find'}>
      <button type="button" aria-expanded={selected} onClick={() => at.change(linkTo(at.screen, first))}>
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
      {selected && shown.stage && tried && (
        <div className="dz-trybody">
          <Sizes at={at} found={found} shown={shown} />
          <Details tried={tried} stage={shown.stage} fits={shown.fits} />
        </div>
      )}
    </li>
  );
}

function Breaks({ at, tried, shown }: { at: At; tried?: Tried | undefined; shown?: Shown }) {
  const run = useRun(at.design.versionId, at.screen.id);
  if (!run || run.breaks.length === 0) return null;
  return (
    <ul>
      {run.breaks.map((found) => (
        <Item key={found.field.name} at={at} found={found} shown={shown} tried={tried} />
      ))}
    </ul>
  );
}

function Running({ design, screen }: At) {
  const run = useRun(design.versionId, screen.id);
  const fields = useMemo(() => fieldsOf(design, screen).length, [design, screen]);
  if (fields === 0) return <p className="empty-note">This screen shows no content fields.</p>;
  return (
    <div className="dz-tryline">
      <span role="status">{isGoing(run) ? 'Trying content' : runText(run, fields)}</span>
      {run && isGoing(run) && <Progress run={run} />}
      <TryButton design={design} screen={screen} run={run} />
    </div>
  );
}

/** Under the checks: starts a run, and lists what broke. */
export function ContentSection(at: At) {
  const run = useRun(at.design.versionId, at.screen.id);
  return (
    <section className="dz-findgroup dz-trygroup" aria-label="Content">
      <h3>Content {run && !isGoing(run) && <span>{run.breaks.length}</span>}</h3>
      <Running {...at} />
      <Breaks at={at} />
      <Unknown run={run} />
    </section>
  );
}

/** In place of the checks while a value is on the page. */
export function ContentPanel(props: At & { tried: Tried; shown: Shown; onHide: () => void }) {
  const { tried, shown, onHide, ...at } = props;
  const run = useRun(at.design.versionId, at.screen.id);
  return (
    <section className="rv-comments dz-comments dz-checks" aria-label="Content">
      <div className="thread-head">
        <h2>{run ? `Content · ${run.breaks.length}` : 'Content'}</h2>
        <span className="dz-dim">Tried in this browser</span>
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Hide checks"
          onClick={onHide}
          {...tip('Hide checks (h)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <button type="button" className="btn ghost dz-tryback" onClick={() => at.change({ try: undefined })}>
        <Icon name="prev" />
        All checks
      </button>
      {!shown.found && (
        <p className="empty-note">
          The page shows {tried.field.name} with {tried.label}.{' '}
          {run ? 'This value was not found to break it.' : 'Try the content to see what it breaks.'}
        </p>
      )}
      {(!run || isGoing(run)) && <Running {...at} />}
      <div className="dz-findgroup">
        <Breaks at={at} tried={tried} shown={shown} />
      </div>
    </section>
  );
}
