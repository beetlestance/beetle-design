/* Review's stage while comparing (comparison plan, steps 3 and 4): Before and After at one
   scale, After alone with its regions, Swipe, Diff, or After in both skins, under the status
   line. After is always the revision under review; comments and pins act on it. */
import type { ReactNode } from 'react';
import { FindingMarks } from '../FindingMarks.js';
import type { Case, ReviewModel, Shot } from '../model.js';
import { otherSkin } from '../selection.js';
import { ShotImage } from '../ShotImage.js';
import { Figure, shotName } from '../Figure.js';
import type { ViewPrefs } from '../useViewPrefs.js';
import { CompareStatus, slotName } from './CompareStatus.js';
import { Diff } from './Diff.js';
import { capturePicture, dims, type Pair } from './matching.js';
import { drawnRegions, RegionMarks } from './Regions.js';
import { Swipe, unionOf, type Side } from './Swipe.js';
import type { Comparing } from './useComparing.js';

export interface StageProps {
  model: ReviewModel;
  item: Case;
  cmp: Comparing;
  pair: Pair;
  prefs: ViewPrefs;
  highlight?: string | undefined;
  /** Comment pins over After; `place` is whether a click there pins a new comment. */
  pins: (place: boolean) => ReactNode;
  onShot: (id: string) => void;
}

function sides({ model, item, cmp, pair }: StageProps): { before?: Side; after: Side } {
  const { before, after } = cmp.labels;
  const slot = slotName(model, pair.after);
  const afterSide = {
    picture: model.picture(pair.after),
    label: `After · ${after}`,
    alt: `After, ${after}: ${shotName(model, item, pair.after)}`,
  };
  if (!pair.before) return { after: afterSide };
  return {
    after: afterSide,
    before: {
      picture: capturePicture(pair.before),
      label: `Before · ${before}`,
      alt: `Before, ${before}: ${item.title}, ${slot}`,
    },
  };
}

/** After's figure, with its findings, the region outlines and the pins. */
function AfterFigure(props: StageProps & { common?: { width: number; height: number }; outlines: boolean }) {
  const { model, cmp, pair, prefs, highlight, pins, common, outlines } = props;
  const side = sides(props).after;
  const at =
    pair.afters.length > 1 ? `capture ${pair.afters.indexOf(pair.after.id) + 1} of ${pair.afters.length} · ` : '';
  const regions = outlines ? drawnRegions(cmp.regions.data) : [];
  return (
    <Figure
      box={side.picture}
      common={common}
      caption={`${side.label} · ${slotName(model, pair.after)}`}
      aside={at + dims(pair.after)}
    >
      <ShotImage key={side.picture.src} picture={side.picture} alt={side.alt} size={prefs.size}>
        <FindingMarks model={model} shot={pair.after} highlight={highlight} />
        {pins(true)}
        <RegionMarks regions={regions} size={pair.after} onZoom={cmp.zoomTo} />
      </ShotImage>
    </Figure>
  );
}

/** Before's figure, or where it would be: an added capture has none. */
function BeforeFigure(props: StageProps & { common: { width: number; height: number } }) {
  const { model, cmp, pair, prefs, common } = props;
  const { before } = sides(props);
  const caption = `Before · ${cmp.labels.before} · ${slotName(model, pair.after)}`;
  if (!before)
    return (
      <Figure box={pair.after} common={common} caption={caption} aside="none">
        <div className="shot-box cmp-missing">
          <p className="stage-title">Not in {cmp.labels.before}</p>
          <p>New in {cmp.labels.after}. Nothing to compare it with.</p>
        </div>
      </Figure>
    );
  return (
    <Figure box={before.picture} common={common} caption={caption} aside={dims(before.picture)}>
      <ShotImage key={before.picture.src} picture={before.picture} alt={before.alt} size={prefs.size} />
    </Figure>
  );
}

function OtherSkin(props: StageProps & { other: Shot; common: { width: number; height: number } }) {
  const { model, item, cmp, prefs, other, common } = props;
  const picture = model.picture(other);
  return (
    <Figure
      box={picture}
      common={common}
      caption={`After · ${cmp.labels.after} · ${slotName(model, other)}`}
      aside={dims(other)}
    >
      <ShotImage key={picture.src} picture={picture} alt={`After: ${shotName(model, item, other)}`} size={prefs.size} />
    </Figure>
  );
}

function Shown(props: StageProps) {
  const { model, cmp, pair, prefs, pins } = props;
  const { before, after } = sides(props);
  if ((cmp.mode === 'swipe' || cmp.mode === 'diff') && before) {
    if (cmp.mode === 'diff') return <Diff after={after} before={before} size={prefs.size} />;
    const overlay = (
      <>
        {pins(false)}
        <RegionMarks regions={drawnRegions(cmp.regions.data)} size={pair.after} />
      </>
    );
    const key = cmp.zoom ? `${cmp.zoom.x},${cmp.zoom.y}` : 'swipe';
    const caption = `${before.label} ⟷ ${after.label} · ${slotName(model, pair.after)}`;
    return (
      <Swipe
        key={key}
        left={before}
        right={after}
        size={prefs.size}
        caption={caption}
        overlay={overlay}
        focus={cmp.zoom}
      />
    );
  }
  const other = cmp.mode === 'skins' ? otherSkin(model, pair.after) : undefined;
  if (other)
    return [
      <AfterFigure key="a" {...props} common={unionOf(pair.after, other)} outlines={false} />,
      <OtherSkin key="o" {...props} other={other} common={unionOf(pair.after, other)} />,
    ];
  if (cmp.mode === 'alone') return <AfterFigure {...props} outlines />;
  const common = unionOf(pair.after, pair.before ?? pair.after);
  return [
    <BeforeFigure key="b" {...props} common={common} />,
    <AfterFigure key="a" {...props} common={common} outlines />,
  ];
}

/** The stage while comparing a capture After has. */
export function CompareStage(props: StageProps) {
  const { model, cmp, pair, prefs, onShot } = props;
  const single = cmp.mode === 'alone' || ((cmp.mode === 'swipe' || cmp.mode === 'diff') && pair.before);
  return (
    <div className={`rv-stage surround-${prefs.surround} size-${prefs.size} is-comparing`}>
      <CompareStatus model={model} cmp={cmp} pair={pair} onShot={onShot} />
      <div className={single ? 'rv-single' : 'rv-pair'}>
        <Shown {...props} />
      </div>
    </div>
  );
}
