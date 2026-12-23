import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReviewModel } from '../model.js';
import { reviewSearch } from '../ScreenTabs.js';
import { coverageOf, type CoverageEntry, type CoverageGroup } from './coverage.js';
import { Chip, ListBlock, ListScreen } from './ListScreen.js';
import { SideCoverage, useSideLead } from './SideCoverage.js';
import { needsTall, type ListRow } from './WindowedList.js';

const LEAD =
  'What the bundle claims against what it contains. A shot without a scan record is "not scanned", never clean.';

function rowOf(params: URLSearchParams, entry: CoverageEntry): ListRow {
  return {
    key: entry.key,
    search: reviewSearch(params, { case: entry.caseId, shot: entry.shot }),
    label: [`${entry.caseId}: ${entry.detail}`, entry.chip].filter(Boolean).join(', '),
    content: (
      <>
        <span className="ls-main">{entry.caseId}</span> <span className="ls-detail">{entry.detail}</span>
        {entry.chip && (
          <>
            {' '}
            <Chip tone="warn">{entry.chip}</Chip>
          </>
        )}
      </>
    ),
  };
}

function Block({ group, params }: { group: CoverageGroup; params: URLSearchParams }) {
  const rows = useMemo(() => group.entries.map((e) => rowOf(params, e)), [group, params]);
  return (
    <ListBlock
      id={`coverage-${group.id}`}
      title={group.title}
      name={group.title}
      count={group.count}
      tone={group.tone}
      empty={group.empty}
      rows={rows}
      tall={needsTall(group.entries.map((e) => e.detail))}
    />
  );
}

/** Coverage: what the bundle claims against what it holds (viewer plan, Screens), in the
    reference's two columns: what is missing or unexpected on the left, Not scanned on the right.
    Each line opens its case, or its first unscanned shot, in Review. */
export function CoverageScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [params] = useSearchParams();
  const side = useSideLead(model);
  const groups = useMemo(() => coverageOf(model), [model]);
  const column = (right: boolean) =>
    groups.filter((g) => (g.id === 'unscanned') === right).map((g) => <Block key={g.id} group={g} params={params} />);
  return (
    <ListScreen
      model={model}
      project={project}
      screen="coverage"
      title="Coverage"
      lead={side ?? LEAD}
      before={<SideCoverage />}
    >
      <div className="ls-col">{column(false)}</div>
      <div className="ls-col">{column(true)}</div>
    </ListScreen>
  );
}
