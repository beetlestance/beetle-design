/* A Stylesheet page compared with an earlier version: the page as each version draws it, side by
   side or After alone, with its comments and Approve. */
import { useMemo, useState } from 'react';
import { Message } from '../../../components/Message.js';
import { liveModes, shownMode, type LiveWay } from '../../review/compare/modes.js';
import type { Design } from '../model.js';
import { PartApproving } from '../partApproval.js';
import { PartShell, usePartZoom, type PartProps, type Ways } from '../PartShell.js';
import type { BoardZoom } from '../useBoardZoom.js';
import { useReviewView, type ReviewView } from '../useReviewView.js';
import { useQueryChange, wayOf } from '../view.js';
import { labelOfId } from '../versions.js';
import { changedIn, pagesOf, type Page, type PageId } from './pages.js';
import { openPage } from './section.js';
import { approvalOf, marksOn, Panel, picked, usePageReviewing } from './StylesheetReview.js';
import { StylesheetStage } from './StylesheetStage.js';

/** The ways of comparing: a page scrolls, so it is not laid over another. */
function useWays(label: string): Ways {
  const [params] = useQueryChange();
  const options = liveModes(
    { beside: `Before ${label} and After side by side`, alone: 'After only', swipe: '', diff: '' },
    'a Stylesheet page is compared side by side',
  );
  return { options, way: shownMode(options, wayOf(params)) as LiveWay };
}

interface SideProps {
  props: PartProps;
  view: ReviewView;
  design: Design;
  /** "Before", and "v1". */
  label: 'Before' | 'After';
  version: string;
  page: Page | undefined;
  changed: ReadonlySet<string>;
  zoom: BoardZoom;
  marks: ReturnType<typeof marksOn>;
  pin: boolean;
  onPick: Parameters<typeof StylesheetStage>[0]['onPick'];
  onSelect: (comment: string) => void;
  onScale: (percent: number) => void;
}

function Side(side: SideProps) {
  const { props, view, design, label, version, page, zoom } = side;
  const { workspace, screen } = props;
  if (!page)
    return (
      <div className="stage-note dz-absent">
        <Message small title={`This page is not in ${version}`} />
      </div>
    );
  const note = side.changed.size > 0 ? `Changed · ${side.changed.size} marked` : undefined;
  return (
    <StylesheetStage
      key={`${page.id} ${design.versionId}`}
      workspace={{ ...workspace, design }}
      {...{ screen, page, zoom }}
      changed={side.changed}
      look={view.look}
      marks={side.marks}
      pin={side.pin}
      onPick={side.onPick}
      onSelect={side.onSelect}
      onScale={side.onScale}
      said={{ what: `${label} · ${version}`, note }}
    />
  );
}

const NOTHING: ReadonlySet<string> = new Set();

/** The page in both versions, and what of After's differs. */
function usePageAt({ workspace, name }: PartProps, before: Design | undefined, skin: string) {
  return useMemo(() => {
    const pages = pagesOf(workspace.design, skin);
    const found = (list: Page[]) => list.find((p) => p.id === name);
    const [then, now] = [before && found(pagesOf(before, skin)), found(pages)];
    // Shown where neither version has the page any more.
    const page = now ?? then ?? (pages[0] as Page);
    return { pages, page, then, now, changed: before && now ? changedIn(now, then) : NOTHING };
  }, [workspace.design, before, skin, name]);
}

/** Before, unless After is alone, and After, which takes the comments. */
function Sides(
  props: PartProps & {
    before: Design | undefined;
    view: ReviewView;
    zoom: BoardZoom;
    found: ReturnType<typeof usePageAt>;
    reviewing: ReturnType<typeof usePageReviewing>;
    way: LiveWay;
    onScale: (percent: number) => void;
  },
) {
  const { workspace, against, before, view, zoom, found, reviewing, way, onScale } = props;
  const { design, answer } = workspace;
  const { page, then, now, changed } = found;
  const onSelect = (id: string) => {
    const pin = reviewing.mine.find((p) => p.comment.id === id);
    if (pin) reviewing.select(pin);
  };
  const shared = { props, view, zoom, onSelect };
  return (
    <div className="dz-sides">
      {way !== 'alone' && before && (
        <div className="dz-side">
          <Side
            {...shared}
            design={before}
            label="Before"
            version={labelOfId(answer.versions, against)}
            page={then}
            changed={NOTHING}
            marks={undefined}
            pin={false}
            onPick={() => undefined}
            onScale={() => undefined}
          />
        </div>
      )}
      <div className="dz-side">
        <Side
          {...shared}
          design={design}
          label="After"
          version={labelOfId(answer.versions, design.versionId)}
          page={now}
          changed={changed}
          marks={marksOn(workspace, page, reviewing)}
          pin={reviewing.pin}
          onPick={(hit) => picked(page, reviewing, hit)}
          onScale={onScale}
        />
      </div>
    </div>
  );
}

export function PageCompare(props: PartProps & { before: Design | undefined }) {
  const { workspace, screen, against } = props;
  const [params, change] = useQueryChange();
  const view = useReviewView(workspace, screen, false);
  const found = usePageAt(props, props.before, view.look.skin.id);
  const { page, pages } = found;
  const ways = useWays(labelOfId(workspace.answer.versions, against));
  const zoom = usePartZoom(`${page.id}/${view.look.viewport.width}`);
  const [percent, setPercent] = useState(100);
  const reviewing = usePageReviewing(workspace, screen, view, page);
  const stage = <Sides {...{ ...props, view, zoom, found, reviewing }} way={ways.way} onScale={setPercent} />;
  const panel = (
    <PartApproving workspace={workspace} {...approvalOf(workspace, page)}>
      <Panel {...{ workspace, page, reviewing }} />
    </PartApproving>
  );
  const choices = {
    heading: 'Stylesheet',
    current: page.id,
    under: screen.id,
    list: pages.map(({ id, title }) => ({ id, title })),
    onPick: (id: string) => change(openPage(params, id as PageId)),
  };
  const said = `${page.title} page`;
  return <PartShell {...{ ...props, view, reviewing, zoom, percent, ways, stage, panel, said, choices }} />;
}
