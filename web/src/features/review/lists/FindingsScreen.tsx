import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Finding, ReviewModel } from '../model.js';
import { reviewSearch, useScreen } from '../ScreenTabs.js';
import { labelOf } from '../selection.js';
import { plural } from './coverage.js';
import { findingGroups, type FindingEntry, type Impact, type RuleGroup } from './findings.js';
import { Chip, ListBlock, ListScreen, type Tone } from './ListScreen.js';
import { needsTall, type ListRow } from './WindowedList.js';

/** Rule blocks drawn at first, and added per "Show more"; each block windows its own rows. */
const RULES_PER_PAGE = 40;

const TONES: Record<Impact, Tone> = { critical: 'fail', serious: 'fail', moderate: 'warn', minor: 'mute' };

type Shown = Pick<Finding, 'message' | 'selector' | 'impact' | 'box'>;

/** Whether the finding is drawn on its screenshot: a box, or none measured. */
const measured = (finding: Shown) => (finding.box ? 'Outlined on the screenshot' : 'Not measured on the screenshot');

/** The row's name repeats its visible text in DOM order, so speech input can say what it sees
    (WCAG 2.5.3). The message comes last: when the row cuts it short, what shows is still the
    start of the name. */
const nameOf = (main: string, finding: Shown) =>
  `${main}: ${measured(finding)}, ${finding.impact}, ${[finding.message, finding.selector].filter(Boolean).join(' ')}`;

/** Whether it is outlined and the severity chip (shown at the end of the row), then the message
    with its selector after it, as in the reference. */
function details(finding: Shown) {
  return (
    <>
      <span className="ls-tags">
        <span className="ls-measured">{measured(finding)}</span>{' '}
        <Chip tone={TONES[finding.impact]}>{finding.impact}</Chip>
      </span>{' '}
      <span className="ls-detail">
        {finding.message}
        {finding.selector && <span className="ls-selector"> {finding.selector}</span>}
      </span>
    </>
  );
}

function rowOf(model: ReviewModel, params: URLSearchParams, entry: FindingEntry): ListRow {
  const { finding, shot, key } = entry;
  if (!shot) {
    const main = `Shot ${finding.shot} is not in this revision`;
    return {
      key,
      label: nameOf(main, finding),
      content: (
        <>
          <span className="ls-main">{main}</span> {details(finding)}
        </>
      ),
    };
  }
  const where = [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant].filter(
    Boolean,
  );
  const main = [shot.case, ...where].join(' · ');
  return {
    key,
    search: reviewSearch(params, { case: shot.case, shot: shot.id, finding: key }),
    label: nameOf(main, finding),
    content: (
      <>
        <span className="ls-main">{main}</span> {details(finding)}
      </>
    ),
  };
}

const unscannedOf = (model: ReviewModel) => model.shotCount - model.scannedCount;

/** The reference's lead: how much of the bundle the scans cover, then what they found. */
function leadOf(model: ReviewModel, groups: RuleGroup[]): string {
  const scanned = `${model.scannedCount.toLocaleString()} of ${plural(model.shotCount, 'shot')} were scanned in this bundle`;
  const boxed = model.findings.filter((f) => f.box).length;
  const found = `${plural(model.findings.length, 'finding')} under ${plural(groups.length, 'rule')}, worst first`;
  return `${scanned}: ${found}; ${boxed.toLocaleString()} outlined on the screenshot, ${(model.findings.length - boxed).toLocaleString()} not measured. Uploaded with the screenshots.`;
}

/** No findings, said so that it is never read as clean: how many shots were scanned, how many
    were not, and the way to them in Coverage (the reference's findings-none state). */
function NoFindings({ model }: { model: ReviewModel }) {
  const [, go] = useScreen();
  const open = unscannedOf(model);
  return (
    <div className="ls-none">
      <h2 className="ls-none-head">
        {model.scannedCount === 0
          ? 'No shot was scanned, so nothing was checked.'
          : `No findings in ${plural(model.scannedCount, 'scanned shot')}.`}
      </h2>
      {open > 0 && (
        <p>{`${plural(open, 'shot')} ${open === 1 ? 'was' : 'were'} not scanned, so ${open === 1 ? 'it' : 'they'} may still have problems.`}</p>
      )}
      {open > 0 && (
        <button type="button" className="btn ghost" onClick={() => go('coverage')}>
          See unscanned shots
        </button>
      )}
    </div>
  );
}

/** Findings: what the checks found, grouped by rule, then case (viewer plan, Screens). Each
    finding opens its screenshot in Review with its box drawn. */
export function FindingsScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [params] = useSearchParams();
  const groups = useMemo(() => findingGroups(model), [model]);
  const [shown, setShown] = useState(RULES_PER_PAGE);
  const visible = groups.slice(0, shown);
  const rows = useMemo(
    () => groups.slice(0, shown).map((g) => g.entries.map((e) => rowOf(model, params, e))),
    [model, groups, shown, params],
  );
  if (groups.length === 0)
    return (
      <ListScreen model={model} project={project} screen="findings" title="Findings">
        <NoFindings model={model} />
      </ListScreen>
    );
  return (
    <ListScreen model={model} project={project} screen="findings" title="Findings" lead={leadOf(model, groups)}>
      {visible.map((g, i) => (
        <ListBlock
          key={g.rule}
          id={`rule-${i}`}
          title={g.rule}
          name={`Rule ${g.rule}`}
          count={g.entries.length.toLocaleString()}
          empty=""
          rows={rows[i] ?? []}
          tall={needsTall(g.entries.map((e) => `${e.finding.message} ${e.finding.selector ?? ''}`))}
        />
      ))}
      {groups.length > shown && (
        <button type="button" className="btn ghost ls-more" onClick={() => setShown((n) => n + RULES_PER_PAGE)}>
          {`Show ${Math.min(RULES_PER_PAGE, groups.length - shown)} more rules of ${groups.length - shown}`}
        </button>
      )}
    </ListScreen>
  );
}
