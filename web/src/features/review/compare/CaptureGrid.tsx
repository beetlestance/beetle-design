/* An ambiguous slot side by side: every capture of both revisions, Before on the left and After
   on the right, a row for each. All are at one scale; a side with fewer leaves its cell empty.
   Each After capture has its own pins, and a press on it comments on that capture. */
import { Figure, shotName } from '../Figure.js';
import { FindingMarks } from '../FindingMarks.js';
import { ShotImage } from '../ShotImage.js';
import { capturePicture, type Capture } from './matching.js';
import { cssSize } from '../model.js';
import type { StageProps } from './CompareStage.js';
import { unionOf } from './Swipe.js';
import { slotName } from './CompareStatus.js';

function Before({ capture, n, props, common }: CellProps & { capture: Capture }) {
  const { model, item, cmp, pair, prefs } = props;
  const picture = capturePicture(capture, model.density(capture.width, pair.after.viewport));
  const alt = `Before, ${cmp.labels.before}, capture ${n}: ${item.title}, ${slotName(model, pair.after)}`;
  return (
    <Figure box={cssSize(picture)} common={common} caption={`Before · Capture ${n}`}>
      <ShotImage key={picture.src} picture={picture} alt={alt} size={prefs.size} />
    </Figure>
  );
}

function After({ id, n, props, common }: CellProps & { id: string }) {
  const { model, item, cmp, prefs, highlight, pins } = props;
  const shot = model.shotsOf(item.id).find((s) => s.id === id);
  if (!shot) return <Empty common={common} />;
  const picture = model.picture(shot);
  const alt = `After, ${cmp.labels.after}, capture ${n}: ${shotName(model, item, shot)}`;
  return (
    <Figure box={cssSize(picture)} common={common} caption={`After · Capture ${n}`}>
      <ShotImage key={picture.src} picture={picture} alt={alt} size={prefs.size}>
        <FindingMarks model={model} shot={shot} highlight={highlight} />
        {pins(true, shot)}
      </ShotImage>
    </Figure>
  );
}

/** The room of a capture one side does not have. */
const Empty = ({ common }: { common: CellProps['common'] }) => (
  <Figure box={common} common={common}>
    {null}
  </Figure>
);

interface CellProps {
  props: StageProps;
  n: number;
  common: { width: number; height: number };
}

export function CaptureGrid(props: StageProps) {
  const { model, item, pair } = props;
  const { befores, afters } = pair;
  const shots = model.shotsOf(item.id).filter((s) => afters.includes(s.id));
  const sizes = [...befores, ...shots].map((c) =>
    cssSize({ ...c, density: model.density(c.width, pair.after.viewport) }),
  );
  const common = sizes.reduce(unionOf, cssSize(model.picture(pair.after)));
  return (
    <div className="cmp-grid">
      {Array.from({ length: Math.max(befores.length, afters.length) }, (_, i) => {
        const before = befores[i];
        const after = afters[i];
        const cell = { props, n: i + 1, common };
        return (
          <div key={i} className="rv-pair">
            {before ? <Before {...cell} capture={before} /> : <Empty common={common} />}
            {after ? <After {...cell} id={after} /> : <Empty common={common} />}
          </div>
        );
      })}
    </div>
  );
}
