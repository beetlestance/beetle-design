import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReviewModel } from '../model.js';
import { reviewSearch } from '../ScreenTabs.js';
import { labelOf } from '../selection.js';
import { plural } from './coverage.js';
import { findingGroups, type FindingEntry, type Impact, type RuleGroup } from './findings.js';
import { ListBlock, ListScreen, type Tone } from './ListScreen.js';
import type { ListRow } from './WindowedList.js';

/** Rule blocks drawn at first, and added per "Show more"; each block windows its own rows. */
const RULES_PER_PAGE = 40;

const TONES: Record<Impact, Tone> = { critical: 'fail', serious: 'fail', moderate: 'warn', minor: 'mute' };

/** The row's name repeats its visible text in order, so speech input can say what it sees (WCAG 2.5.3). */
const nameOf = (main: string, finding: { message: string; impact: Impact }) =>
  `${main}: ${finding.message.replace(/\.$/, '')}, ${finding.impact}`;

function rowOf(model: ReviewModel, params: URLSearchParams, entry: FindingEntry): ListRow {
  const { finding, shot, index } = entry;
  const impact = <span className={`ls-impact is-${TONES[finding.impact]}`}>{finding.impact}</span>;
  if (!shot)
    return {
      key: String(index),
      label: nameOf(`Shot ${finding.shot} is not in this revision`, finding),
      content: (
        <>
          <span className="ls-main">{`Shot ${finding.shot} is not in this revision`}</span>{' '}
          <span className="ls-detail">{finding.message}</span> {impact}
        </>
      ),
    };
  const item = model.caseById(shot.case);
  const where = [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant].filter(
    Boolean,
  );
  const title = item?.title ?? shot.case;
  const main = [title, ...where].join(' · ');
  return {
    key: String(index),
    search: reviewSearch(params, { case: shot.case, shot: shot.id, finding: index }),
    label: nameOf(main, finding),
    content: (
      <>
        <span className="ls-main">{main}</span>{' '}
        <span className="ls-detail" title={finding.selector}>
          {finding.message}
        </span>{' '}
        {impact}
      </>
    ),
  };
}

/** What the scans cover, in the app-states wording: never "No problems". */
function scanNote(model: ReviewModel): string {
  if (model.scannedCount === 0) return 'No shot was scanned, so nothing was checked. Not scanned is not clean.';
  const open = model.shotCount - model.scannedCount;
  return `${model.scannedCount.toLocaleString()} scanned ${model.scannedCount === 1 ? 'shot' : 'shots'}; ${plural(open, 'shot')} not scanned.`;
}

function leadOf(model: ReviewModel, groups: RuleGroup[]): string {
  if (groups.length === 0 || model.scannedCount === 0) return scanNote(model);
  return `${plural(model.findings.length, 'finding')} under ${plural(groups.length, 'rule')}, worst first, in ${scanNote(model)}`;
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
  return (
    <ListScreen model={model} project={project} screen="findings" title="Findings" lead={leadOf(model, groups)}>
      {groups.length === 0 && (
        <section className="ls-block" aria-labelledby="findings-none">
          <h2 id="findings-none" className="ls-head">
            <span className="ls-name">No findings</span>
          </h2>
          <p className="ls-empty">
            {model.scannedCount === 0
              ? 'Findings come from scans; this revision has none.'
              : `No findings in ${scanNote(model)}`}
          </p>
        </section>
      )}
      {visible.map((g, i) => (
        <ListBlock
          key={g.rule}
          id={`rule-${i}`}
          title={<code>{g.rule}</code>}
          name={`Rule ${g.rule}`}
          count={`${g.worst} · ${plural(g.entries.length, 'finding')} in ${plural(g.cases, 'case')}`}
          tone={TONES[g.worst]}
          empty=""
          rows={rows[i] ?? []}
        />
      ))}
      {groups.length > shown && (
        <button type="button" className="btn ls-more" onClick={() => setShown((n) => n + RULES_PER_PAGE)}>
          {`Show ${Math.min(RULES_PER_PAGE, groups.length - shown)} more rules of ${groups.length - shown}`}
        </button>
      )}
    </ListScreen>
  );
}
