/* A shot whose screenshot comparison failed in the run that made the bundle: the dock's
   comparison modes compare the baseline (the shot, the reviewed image) with this run's Actual,
   and Diff shows the run's own diff image when it has one. Pins and findings stay on the baseline. */
import type { ReactNode } from 'react';
import { Diff } from './compare/Diff.js';
import { useRegions } from './compare/data.js';
import { drawnRegions, RegionMarks } from './compare/Regions.js';
import { Swipe, unionOf, type Side } from './compare/Swipe.js';
import { Figure, shotName } from './Figure.js';
import { FindingMarks } from './FindingMarks.js';
import type { Case, Picture, ReviewModel, Shot } from './model.js';
import { ShotImage } from './ShotImage.js';
import type { CompareMode } from './compare/link.js';
import type { ViewPrefs } from './useViewPrefs.js';

export interface EvidenceProps {
  model: ReviewModel;
  item: Case;
  shot: Shot;
  actual: Picture;
  diff: Picture | undefined;
  mode: CompareMode;
  prefs: ViewPrefs;
  highlight?: string | undefined;
  pins?: ((place: boolean) => ReactNode) | undefined;
}

/** Where the baseline and this run's Actual differ, from the installation's comparison. */
export function useRunRegions(model: ReviewModel, shot: Shot, actual: Picture | undefined) {
  return useRegions(model.project.id, actual ? shot.sha256 : undefined, actual?.sha256);
}

function sidesOf({ model, item, shot, actual }: EvidenceProps): { baseline: Side; run: Side } {
  const name = shotName(model, item, shot);
  return {
    baseline: { picture: model.picture(shot), label: 'Baseline', alt: `Baseline: ${name}` },
    run: { picture: actual, label: 'Actual · this run', alt: `Actual from this run: ${name}` },
  };
}

function Baseline(props: EvidenceProps & { common: { width: number; height: number }; regions: ReactNode }) {
  const { model, shot, prefs, highlight, pins, common, regions } = props;
  const { baseline } = sidesOf(props);
  return (
    <Figure box={baseline.picture} common={common} caption={baseline.label}>
      <ShotImage key={baseline.picture.src} picture={baseline.picture} alt={baseline.alt} size={prefs.size}>
        <FindingMarks model={model} shot={shot} highlight={highlight} />
        {pins?.(true)}
        {regions}
      </ShotImage>
    </Figure>
  );
}

function Actual(props: EvidenceProps & { common?: { width: number; height: number }; regions: ReactNode }) {
  const { prefs, common, regions, mode } = props;
  const { run } = sidesOf(props);
  return (
    <Figure box={run.picture} common={common} caption={mode === 'beside' ? run.label : undefined}>
      <ShotImage key={run.picture.src} picture={run.picture} alt={run.alt} size={prefs.size}>
        {regions}
      </ShotImage>
    </Figure>
  );
}

/** The run's own diff image, else one drawn from the two images. */
function RunDiff(props: EvidenceProps) {
  const { diff, prefs } = props;
  const { baseline, run } = sidesOf(props);
  if (!diff) return <Diff after={run} before={baseline} size={prefs.size} />;
  return (
    <Figure box={diff}>
      <ShotImage key={diff.src} picture={diff} alt={`The diff image from this run: ${run.alt}`} size={prefs.size} />
    </Figure>
  );
}

export function EvidenceStage(props: EvidenceProps) {
  const { model, shot, actual, mode, prefs, pins } = props;
  const regions = drawnRegions(useRunRegions(model, shot, actual).data);
  // Regions are in the Actual's pixels: drawn on the baseline only when the two are the same size.
  const marks = (size: { width: number; height: number }) =>
    size.width === actual.width && size.height === actual.height ? <RegionMarks regions={regions} size={size} /> : null;
  const { baseline, run } = sidesOf(props);
  if (mode === 'diff')
    return (
      <div className="rv-single">
        <RunDiff {...props} />
      </div>
    );
  if (mode === 'swipe')
    return (
      <div className="rv-single">
        <Swipe left={baseline} right={run} size={prefs.size} overlay={pins?.(false)} />
      </div>
    );
  if (mode === 'alone')
    return (
      <div className="rv-single">
        <Actual {...props} regions={marks(actual)} />
      </div>
    );
  const common = unionOf(shot, actual);
  return (
    <div className="rv-pair">
      <Baseline {...props} common={common} regions={marks(shot)} />
      <Actual {...props} common={common} regions={marks(actual)} />
    </div>
  );
}
