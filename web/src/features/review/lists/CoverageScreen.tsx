import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReviewModel } from '../model.js';
import { reviewSearch } from '../ScreenTabs.js';
import { coverageOf, plural, type CoverageEntry } from './coverage.js';
import { ListBlock, ListScreen } from './ListScreen.js';
import type { ListRow } from './WindowedList.js';

function rowOf(params: URLSearchParams, entry: CoverageEntry): ListRow {
  return {
    key: entry.key,
    search: reviewSearch(params, { case: entry.caseId, shot: entry.shot }),
    label: `${entry.title}: ${entry.detail}`,
    content: (
      <>
        <span className="ls-main">{entry.title}</span>
        <span className="ls-detail">{entry.detail}</span>
      </>
    ),
  };
}

/** Coverage: what the bundle claims against what it holds (viewer plan, Screens). Each line
    opens its case, or its first unscanned shot, in Review. */
export function CoverageScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [params] = useSearchParams();
  const groups = useMemo(() => coverageOf(model), [model]);
  const rows = useMemo(() => groups.map((g) => g.entries.map((e) => rowOf(params, e))), [groups, params]);
  const lead = `${model.scannedCount.toLocaleString()} of ${plural(model.shotCount, 'shot')} scanned. A shot without a scan record is not scanned, never clean.`;
  return (
    <ListScreen model={model} project={project} screen="coverage" title="Coverage" lead={lead}>
      {groups.map((g, i) => (
        <ListBlock
          key={g.id}
          id={`coverage-${g.id}`}
          title={g.title}
          name={g.title}
          count={g.count}
          tone={g.entries.length > 0 ? g.tone : 'mute'}
          empty={g.empty}
          rows={rows[i] ?? []}
        />
      ))}
    </ListScreen>
  );
}
