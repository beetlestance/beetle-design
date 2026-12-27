/* A screenshot's problem looked at in one of its places: the picture, the part, and Review there. */
import { NoPicture, type Shown } from '../../checks/Detail.js';
import { CopySelector } from '../FindingDetails.js';
import type { ReviewModel } from '../model.js';
import { reviewSearch } from '../ScreenTabs.js';
import { whereSaid, type Found, type ShotProblem } from './problems.js';
import { ShotPicture } from './ShotPicture.js';

interface At {
  model: ReviewModel;
  /** The link's query without what Checks alone reads. */
  params: URLSearchParams;
}

function part({ finding }: Found) {
  if (!finding.selector) return undefined;
  return (
    <p className="ck-on">
      On <code>{finding.selector}</code>
      <CopySelector selector={finding.selector} />
    </p>
  );
}

function more({ finding }: Found) {
  return (
    <div className="ck-more">
      {!finding.box && <p>Not measured on the screenshot. {finding.unmeasured ?? 'The finding has no box.'}</p>}
      {finding.snippet && (
        <details>
          <summary>HTML</summary>
          <pre>{finding.snippet}</pre>
        </details>
      )}
    </div>
  );
}

function showFinding({ model, params }: At, found: Found[], place: string): Shown {
  const at = found.find((f) => f.shot.id === place) ?? (found[0] as Found);
  const { finding, shot, unit } = at;
  return {
    at: unit.name,
    picture: <ShotPicture key={shot.id} model={model} shot={shot} finding={finding} />,
    on: part(at),
    more: more(at),
    to: reviewSearch(params, { case: shot.case, shot: shot.id, finding: model.findingKey(finding) }),
  };
}

export function showShot(at: At, problem: ShotProblem, place: string): Shown {
  if (problem.source === 'finding') return showFinding(at, problem.found, place);
  const { unit, missing } = problem;
  const gap = missing.find((m) => `${m.skin},${m.viewport}` === place) ?? missing[0];
  const item = unit.item?.id;
  return {
    at: unit.name,
    picture: (
      <NoPicture>
        {problem.everywhere
          ? 'There is no picture: this state was not captured. Capture it and upload again.'
          : `There is no picture: the bundle expects a screenshot${gap ? ` in ${whereSaid(at.model, gap)}` : ''} and has none.`}
      </NoPicture>
    ),
    to: item === undefined ? undefined : reviewSearch(at.params, { case: item }),
  };
}
