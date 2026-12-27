/* Review's stage while comparing (comparison plan, steps 3 and 4): Before and After at one
   scale, After alone with its regions, Swipe, Diff beside After, or After in both skins. What the comparison
   says is in After's caption; an ambiguous slot's choice of capture is above its picture. After is always the revision under review; comments and pins act on it. */
import type { ReactNode } from 'react';
import { FindingMarks } from '../FindingMarks.js';
import type { Case, ReviewModel, Shot } from '../model.js';
import { labelOf, otherSkin } from '../selection.js';
import { ShotImage } from '../ShotImage.js';
import { Figure, shotName } from '../Figure.js';
import type { ViewPrefs } from '../useViewPrefs.js';
import { capturePick, CompareChip, RegionsNote, slotName } from './CompareStatus.js';
import { Diff } from './Diff.js';
import { capturePicture, dims, type Pair } from './matching.js';
import { drawnRegions, RegionMarks } from './Regions.js';
import { CaptureGrid } from './CaptureGrid.js';
import { Swipe, unionOf, type Side } from './Swipe.js';
import type { Comparing } from './useComparing.js';
import { Message } from '../../../components/Message.js';

export interface StageProps {
  model: ReviewModel;
  item: Case;
  cmp: Comparing;
  pair: Pair;
  prefs: ViewPrefs;
  highlight?: string | undefined;
  /** Comment pins over an After capture, the one on screen unless `of`; `place` is whether a
      click there pins a new comment. */
  pins: (place: boolean, of?: Shot) => ReactNode;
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

/** Each panel's size, on both, only when the two differ. */
function sizeIf(p: { width: number; height: number }, other: { width: number; height: number } | undefined) {
  return other && dims(p) !== dims(other) ? dims(p) : undefined;
}

/** A caption with the ambiguous slot's choice of capture after it. */
function withPick(caption: string | undefined, pick: ReactNode): ReactNode {
  if (!pick) return caption;
  return (
    <>
      {caption}
      {pick}
    </>
  );
}

/** After's figure, with its findings, the region outlines and the pins. Beside names it "After ·
    <revision>"; alone it has no caption row. */
function AfterFigure(props: StageProps & { common?: { width: number; height: number }; outlines: boolean }) {
  const { model, cmp, pair, prefs, highlight, pins, common, outlines } = props;
  const side = sides(props).after;
  const regions = outlines ? drawnRegions(cmp.regions.data) : [];
  const beside = cmp.mode !== 'alone';
  const added = beside && pair.kind === 'added';
  const pick = capturePick('After', cmp, pair, props.onShot);
  return (
    <Figure
      box={side.picture}
      common={common}
      caption={withPick(beside ? (added ? `${side.label} · Added` : side.label) : undefined, pick)}
      aside={beside ? sizeIf(pair.after, pair.before) : undefined}
      // An ambiguous slot says so above both pictures, and an added one in the name itself.
      note={added || (pair.kind === 'ambiguous' && beside) ? undefined : <CompareChip cmp={cmp} />}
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
  const { cmp, pair, prefs, common } = props;
  const { before } = sides(props);
  const caption = withPick(`Before · ${cmp.labels.before}`, capturePick('Before', cmp, pair, props.onShot));
  if (!before)
    return (
      <Figure box={pair.after} common={common} caption={caption}>
        <div className="shot-box stage-note">
          <Message title="No capture">
            <p>Nothing to compare the After with.</p>
          </Message>
        </div>
      </Figure>
    );
  return (
    <Figure box={before.picture} common={common} caption={caption} aside={sizeIf(before.picture, pair.after)}>
      <ShotImage key={before.picture.src} picture={before.picture} alt={before.alt} size={prefs.size} />
    </Figure>
  );
}

/** Both skins: the skin is what tells the two panels apart. */
function BothSkins(props: StageProps & { other: Shot }) {
  const { model, item, pair, prefs, highlight, pins, other } = props;
  const common = unionOf(pair.after, other);
  const after = sides(props).after;
  const otherPicture = model.picture(other);
  return [
    <Figure
      key="a"
      box={after.picture}
      common={common}
      caption={withPick(labelOf(model.skins, pair.after.skin), capturePick('After', props.cmp, pair, props.onShot))}
      aside={sizeIf(pair.after, other)}
      note={<CompareChip cmp={props.cmp} />}
    >
      <ShotImage key={after.picture.src} picture={after.picture} alt={after.alt} size={prefs.size}>
        <FindingMarks model={model} shot={pair.after} highlight={highlight} />
        {pins(true)}
      </ShotImage>
    </Figure>,
    <Figure
      key="o"
      box={otherPicture}
      common={common}
      caption={labelOf(model.skins, other.skin)}
      aside={sizeIf(other, pair.after)}
    >
      <ShotImage
        key={otherPicture.src}
        picture={otherPicture}
        alt={`After, ${props.cmp.labels.after}: ${shotName(model, item, other)}`}
        size={prefs.size}
      />
    </Figure>,
  ];
}

/** What the Diff panel holds: which revision against which, and how many regions once known. */
function diffCaption({ cmp, pair, onShot }: StageProps) {
  const count = drawnRegions(cmp.regions.data).length;
  const found = count ? ` · ${count} ${count === 1 ? 'region differs' : 'regions differ'}` : '';
  const text = `Diff · ${cmp.labels.before} against ${cmp.labels.after}${found}`;
  return withPick(text, capturePick('Before', cmp, pair, onShot));
}

function Shown(props: StageProps) {
  const { model, cmp, pair, prefs, pins } = props;
  const { before, after } = sides(props);
  const common = unionOf(pair.after, pair.before ?? pair.after);
  if (cmp.mode === 'diff' && before)
    return [
      <Diff key="d" after={after} before={before} size={prefs.size} caption={diffCaption(props)} />,
      <AfterFigure key="a" {...props} common={common} outlines={false} />,
    ];
  if (cmp.mode === 'swipe' && before) {
    const note = <CompareChip cmp={cmp} />;
    const overlay = (
      <>
        {pins(false)}
        <RegionMarks regions={drawnRegions(cmp.regions.data)} size={pair.after} />
      </>
    );
    const key = cmp.zoom ? `${cmp.zoom.x},${cmp.zoom.y}` : 'swipe';
    return (
      <Swipe key={key} left={before} right={after} size={prefs.size} overlay={overlay} focus={cmp.zoom} note={note} />
    );
  }
  const other = cmp.mode === 'skins' ? otherSkin(model, pair.after) : undefined;
  if (other) return <BothSkins {...props} other={other} />;
  if (cmp.mode === 'alone') return <AfterFigure {...props} outlines />;
  return [
    <BeforeFigure key="b" {...props} common={common} />,
    <AfterFigure key="a" {...props} common={common} outlines />,
  ];
}

/** The stage while comparing a capture After has. */
export function CompareStage(props: StageProps) {
  const { cmp, pair, prefs } = props;
  const single = cmp.mode === 'alone' || (cmp.mode === 'swipe' && pair.before);
  const grid = cmp.mode === 'beside' && pair.kind === 'ambiguous';
  return (
    <div className={`rv-stage surround-${prefs.surround} size-${prefs.size} is-comparing`}>
      {pair.kind === 'ambiguous' && !single && cmp.mode !== 'skins' && (
        <p className="cmp-over">
          <CompareChip cmp={cmp} />
        </p>
      )}
      {grid ? (
        <CaptureGrid {...props} />
      ) : (
        <div className={single ? 'rv-single' : 'rv-pair'}>
          <Shown {...props} />
        </div>
      )}
      {pair.kind === 'changed' && <RegionsNote regions={cmp.regions} />}
    </div>
  );
}
